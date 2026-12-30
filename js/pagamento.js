/**
 * ATINSÁ · Pagamento dentro da loja (sem redirecionar)
 * ---------------------------------------------------------------
 * Por que este arquivo existe: no Checkout Pro o cliente é jogado para a
 * página do Mercado Pago e encontra "entre na sua conta" antes de ver o
 * preço. Isso afasta quem só quer pagar com Pix. Aqui o pagamento acontece
 * na própria página:
 *
 *   · Pix  -> o servidor pede o QR ao Mercado Pago e a gente desenha o QR
 *             e o código copia-e-cola. O cliente paga pelo app do banco.
 *   · Cartão / outros -> mantém o Checkout Pro como alternativa, em nova aba.
 *
 * O token do Mercado Pago NUNCA chega aqui: quem fala com a API é o servidor.
 * O estoque só baixa quando o webhook confirma o pagamento — a página apenas
 * pergunta o estado a cada poucos segundos.
 */
(function () {
  'use strict';

  var API = 'https://api.grupoatinsa.com.br';
  var estado = {
    pedido: null,
    timer: null,
    tentativas: 0
  };

  function el(sel) { return document.querySelector(sel); }

  function mostrar(tela) {
    ['dados', 'pix', 'cartao'].forEach(function (t) {
      var n = el('[data-pagamento-' + t + ']');
      if (n) n.hidden = (t !== tela);
    });
  }

  function aviso(texto, tipo) {
    var n = el('[data-pagamento-aviso]');
    if (!n) return;
    n.hidden = !texto;
    n.textContent = texto || '';
    n.setAttribute('data-tipo', tipo || 'erro');
  }

  function pedir(caminho, corpo) {
    return fetch(API + caminho, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo || {})
    }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(j.erro || 'falha na comunicação');
        return j;
      });
    });
  }

  /* ---------- abrir a tela ---------- */
  function abrir(carrinho) {
    estado.carrinho = carrinho;
    var caixa = el('[data-pagamento]');
    if (!caixa) return;

    var total = el('[data-pagamento-total]');
    if (total) {
      total.textContent = 'R$ ' + carrinho.total.replace('.', ',');
    }
    caixa.hidden = false;
    caixa.setAttribute('data-aberto', '1');
    mostrar('dados');
    aviso('');
    document.body.style.overflow = 'hidden';

    var nome = el('[data-pagamento-nome]');
    if (nome) nome.focus();
  }

  function fechar() {
    var caixa = el('[data-pagamento]');
    if (caixa) {
      caixa.hidden = true;
      caixa.setAttribute('data-aberto', '0');
    }
    document.body.style.overflow = '';
    if (estado.timer) {
      clearInterval(estado.timer);
      estado.timer = null;
    }
  }

  /* ---------- etapa 1: dados do cliente ---------- */
  function continuarComDados() {
    var nome = (el('[data-pagamento-nome]') || {}).value || '';
    var email = (el('[data-pagamento-email]') || {}).value || '';
    var cpf = (el('[data-pagamento-cpf]') || {}).value || '';
    var tel = (el('[data-pagamento-tel]') || {}).value || '';

    if (nome.trim().length < 3) return aviso('Informe seu nome completo.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return aviso('Confira o e-mail.');
    var doc = cpf.replace(/\D/g, '');
    if (doc.length !== 11 && doc.length !== 14) return aviso('CPF ou CNPJ incompleto.');

    estado.cliente = { nome: nome.trim(), email: email.trim(), cpf: doc, telefone: tel.replace(/\D/g, '') };
    aviso('');
    mostrar('pix');
    pedirPix();
  }

  /* ---------- etapa 2: Pix ---------- */
  function pedirPix() {
    var b = el('[data-pagamento-gerar]');
    if (b) { b.disabled = true; b.textContent = 'Gerando o QR Code…'; }
    aviso('');

    pedir('/pix', {
      codigos: estado.carrinho.itens.map(function (i) { return i.codigo; }),
      reserva: estado.carrinho.reserva,
      cliente: estado.cliente,
      freteEscolhido: estado.carrinho.frete
    }).then(function (r) {
      estado.pedido = r.pedido;

      var qr = el('[data-pix-qr]');
      if (qr && r.pix.qrBase64) {
        qr.src = 'data:image/png;base64,' + r.pix.qrBase64;
        qr.hidden = false;
      }
      var codigo = el('[data-pix-codigo]');
      if (codigo) codigo.value = r.pix.copiaECola || '';

      var ped = el('[data-pix-pedido]');
      if (ped) ped.textContent = r.pedido;

      if (b) b.hidden = true;
      acompanhar();
    }).catch(function (e) {
      if (b) { b.disabled = false; b.textContent = 'Gerar o QR Code do Pix'; }
      aviso('Não foi possível gerar o Pix. ' + e.message);
    });
  }

  function copiar() {
    var campo = el('[data-pix-codigo]');
    if (!campo) return;
    campo.select();
    campo.setSelectionRange(0, 99999);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    if (!ok && navigator.clipboard) {
      navigator.clipboard.writeText(campo.value).catch(function () {});
    }
    var b = el('[data-pix-copiar]');
    if (b) {
      b.textContent = 'Código copiado ✓';
      setTimeout(function () { b.textContent = 'Copiar código Pix'; }, 2500);
    }
  }

  /* ---------- acompanhar o pagamento ---------- */
  function acompanhar() {
    if (estado.timer) clearInterval(estado.timer);
    estado.tentativas = 0;
    estado.timer = setInterval(function () {
      if (!estado.pedido) return;
      estado.tentativas++;
      fetch(API + '/pix/' + encodeURIComponent(estado.pedido))
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d.estado === 'pago' || d.estado === 'baixado') {
            clearInterval(estado.timer);
            mostrar('pago');
            var ok = el('[data-pagamento-pago-numero]');
            if (ok) ok.textContent = estado.pedido;
          } else if (d.estado === 'recusado') {
            clearInterval(estado.timer);
            aviso('O pagamento não foi aprovado. Tente novamente.');
          }
        })
        .catch(function () { /* rede oscilou: tenta de novo no próximo ciclo */ });
      /* depois de 40 minutos sem pagar, para de perguntar */
      if (estado.tentativas > 240) clearInterval(estado.timer);
    }, 10000);
  }

  /* ---------- cartão (Checkout Pro, em outra aba) ---------- */
  function pagarComCartao() {
    var b = el('[data-pagamento-cartao]');
    if (b) { b.disabled = true; b.textContent = 'Abrindo…'; }
    pedir('/checkout', {
      codigos: estado.carrinho.itens.map(function (i) { return i.codigo; }),
      reserva: estado.carrinho.reserva,
      cliente: estado.cliente,
      freteEscolhido: estado.carrinho.frete
    }).then(function (r) {
      if (!r.link) throw new Error('sem link');
      window.location.href = r.link;
    }).catch(function (e) {
      if (b) { b.disabled = false; b.textContent = 'Pagar com cartão ou boleto'; }
      aviso('Não foi possível abrir o cartão. ' + e.message);
    });
  }

  /* ---------- máscaras ---------- */
  function mascararCpf(campo) {
    campo.addEventListener('input', function () {
      var v = campo.value.replace(/\D/g, '').slice(0, 14);
      if (v.length <= 11) {
        v = v.replace(/(\d{3})(\d)/, '$1.$2')
             .replace(/(\d{3})(\d)/, '$1.$2')
             .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
      } else {
        v = v.replace(/^(\d{2})(\d)/, '$1.$2')
             .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
             .replace(/\.(\d{3})(\d)/, '.$1/$2')
             .replace(/(\d{4})(\d)/, '$1-$2');
      }
      campo.value = v;
    });
  }

  function mascararTelefone(campo) {
    campo.addEventListener('input', function () {
      var v = campo.value.replace(/\D/g, '').slice(0, 11);
      v = v.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
      campo.value = v;
    });
  }

  /* ---------- ligação ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var caixa = el('[data-pagamento]');
    if (!caixa) return;

    var cpf = el('[data-pagamento-cpf]');
    var tel = el('[data-pagamento-tel]');
    if (cpf) mascararCpf(cpf);
    if (tel) mascararTelefone(tel);

    document.querySelectorAll('[data-pagamento-continuar]').forEach(function (b) {
      b.addEventListener('click', continuarComDados);
    });
    document.querySelectorAll('[data-pix-gerar]').forEach(function (b) {
      b.addEventListener('click', pedirPix);
    });
    document.querySelectorAll('[data-pix-copiar]').forEach(function (b) {
      b.addEventListener('click', copiar);
    });
    document.querySelectorAll('[data-pagamento-cartao]').forEach(function (b) {
      b.addEventListener('click', pagarComCartao);
    });
    document.querySelectorAll('[data-pagamento-fechar]').forEach(function (b) {
      b.addEventListener('click', fechar);
    });
  });

  /* API para o carrinho abrir a tela */
  window.AtinsaPagamento = {
    abrir: abrir,
    fechar: fechar
  };
})();
