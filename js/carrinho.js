/* =====================================================================
   ATINSÁ · Loja — carrinho e compra
   ---------------------------------------------------------------------
   Regras:
   · cada peça é ÚNICA: ao entrar no carrinho ela fica reservada 20 min
   · preço e disponibilidade vêm SEMPRE do servidor
   · nenhum dado de cartão passa por aqui — o pagamento é no Mercado Pago
   ===================================================================== */
(function () {
  'use strict';

  var API = (function () {
    if (window.ATINSA_API) return String(window.ATINSA_API).replace(/\/$/, '');
    /* em teste local: ?api=http://localhost:3995  (nunca em produção) */
    var q = new URLSearchParams(location.search).get('api');
    if (q && /^https?:\/\/(localhost|127\.0\.0\.1)/.test(q)) return q.replace(/\/$/, '');
    return 'https://api.grupoatinsa.com.br';
  })();
  var CHAVE = 'atinsa.carrinho.v1';

  /* ---------- estado ---------- */
  var estado = {
    itens: [],       // [{codigo, nome, tamanho, preco, expira}]
    subtotal: 0,
    frete: null,
    cep: '',
    token: ''        // prova de que sou dono da reserva
  };

  function salvar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify({
        itens: estado.itens, subtotal: estado.subtotal,
        frete: estado.frete, cep: estado.cep, token: estado.token
      }));
    } catch (e) {}
  }

  function carregar() {
    try {
      var s = JSON.parse(localStorage.getItem(CHAVE) || '{}');
      if (s && Array.isArray(s.itens)) {
        estado.itens = s.itens;
        estado.subtotal = s.subtotal || 0;
        estado.frete = s.frete || null;
        estado.cep = s.cep || '';
        estado.token = s.token || '';
      }
    } catch (e) {}
  }

  /* ---------- utilidades ---------- */
  function reais(v) {
    return 'R$ ' + Number(v).toFixed(2).replace('.', ',');
  }

  function pedir(caminho, corpo) {
    var opcoes = {
      method: corpo ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' }
    };
    if (corpo) opcoes.body = JSON.stringify(corpo);
    return fetch(API + caminho, opcoes).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(j.erro || 'falha na comunicação');
        return j;
      });
    });
  }

  /* ---------- interface ---------- */
  function montarGaveta() {
    if (document.querySelector('[data-carrinho]')) return;

    var el = document.createElement('aside');
    el.className = 'carrinho';
    el.setAttribute('data-carrinho', '');
    el.setAttribute('aria-label', 'Carrinho de compras');
    el.innerHTML =
      '<div class="carrinho__veu" data-carrinho-fechar></div>' +
      '<div class="carrinho__painel" role="dialog" aria-modal="true" aria-labelledby="carrinho-titulo">' +
        '<header class="carrinho__topo">' +
          '<h2 id="carrinho-titulo">Seu carrinho</h2>' +
          '<button class="carrinho__x" type="button" data-carrinho-fechar aria-label="Fechar carrinho">&times;</button>' +
        '</header>' +
        '<p class="carrinho__reserva" data-carrinho-reserva hidden></p>' +
        '<div class="carrinho__itens" data-carrinho-itens></div>' +
        '<div class="carrinho__rodape" data-carrinho-rodape hidden>' +
          '<div class="carrinho__linha"><span>Subtotal</span><strong data-carrinho-subtotal></strong></div>' +
          '<div class="carrinho__cep">' +
            '<label for="carrinho-cep">CEP para o frete</label>' +
            '<div class="carrinho__cep-linha">' +
              '<input id="carrinho-cep" data-carrinho-cep inputmode="numeric" maxlength="9" placeholder="00000-000" autocomplete="postal-code">' +
              '<button class="btn btn--vazio btn--pequeno" type="button" data-carrinho-cotar>Calcular</button>' +
            '</div>' +
          '</div>' +
          '<div class="carrinho__fretes" data-carrinho-fretes></div>' +
          '<div class="carrinho__linha carrinho__linha--total"><span>Total</span><strong data-carrinho-total></strong></div>' +
          '<button class="btn btn--primario carrinho__finalizar" type="button" data-carrinho-finalizar>Finalizar compra</button>' +
          '<p class="carrinho__nota">Pagamento pelo Mercado Pago — Pix, boleto ou cartão.</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(el);

    el.querySelectorAll('[data-carrinho-fechar]').forEach(function (b) {
      b.addEventListener('click', function () { abrir(false); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') abrir(false);
    });

    el.querySelector('[data-carrinho-cotar]').addEventListener('click', cotarFrete);
    el.querySelector('[data-carrinho-finalizar]').addEventListener('click', finalizar);
  }

  function abrir(v) {
    var el = document.querySelector('[data-carrinho]');
    if (!el) return;
    el.setAttribute('data-aberto', v ? '1' : '0');
    document.body.style.overflow = v ? 'hidden' : '';
    if (v) desenhar();
  }

  function desenhar() {
    var el = document.querySelector('[data-carrinho]');
    if (!el) return;

    var alvo = el.querySelector('[data-carrinho-itens]');
    var rodape = el.querySelector('[data-carrinho-rodape]');
    var aviso = el.querySelector('[data-carrinho-reserva]');

    if (!estado.itens.length) {
      alvo.innerHTML = '<p class="carrinho__vazio">Seu carrinho está vazio.<br>' +
        'Cada peça é única — escolha a sua na loja.</p>';
      rodape.hidden = true;
      aviso.hidden = true;
      atualizarBotao();
      return;
    }

    alvo.innerHTML = estado.itens.map(function (i) {
      return '<div class="carrinho__item">' +
        '<div class="carrinho__item-info">' +
          '<span class="carrinho__item-nome">' + i.nome + '</span>' +
          '<span class="carrinho__item-cod">' + i.codigo + ' · ' + i.tamanho + '</span>' +
        '</div>' +
        '<span class="carrinho__item-preco">' + reais(i.preco) + '</span>' +
        '<button class="carrinho__item-x" type="button" data-soltar="' + i.codigo + '" aria-label="Remover ' + i.codigo + '">&times;</button>' +
      '</div>';
    }).join('');

    alvo.querySelectorAll('[data-soltar]').forEach(function (b) {
      b.addEventListener('click', function () { remover(b.getAttribute('data-soltar')); });
    });

    rodape.hidden = false;
    el.querySelector('[data-carrinho-subtotal]').textContent = reais(estado.subtotal);
    var total = estado.subtotal + (estado.frete ? Number(estado.frete.preco) : 0);
    el.querySelector('[data-carrinho-total]').textContent = reais(total);

    var minutos = minutosRestantes();
    if (minutos !== null) {
      aviso.hidden = false;
      aviso.textContent = minutos > 0
        ? 'Peça reservada para você por ' + minutos + ' min.'
        : 'A reserva expirou. Refaça a escolha.';
      aviso.setAttribute('data-expirada', minutos > 0 ? '0' : '1');
    }
    atualizarBotao();
  }

  function minutosRestantes() {
    if (!estado.itens.length) return null;
    var exp = new Date(estado.itens[0].expira).getTime();
    if (!exp) return null;
    return Math.max(0, Math.round((exp - Date.now()) / 60000));
  }

  function atualizarBotao() {
    var n = estado.itens.length;
    var b = document.querySelector('[data-abrir-carrinho]');
    if (!b) return;
    b.querySelector('[data-carrinho-conta]').textContent = n;
    b.setAttribute('data-vazio', n ? '0' : '1');
  }

  /* ---------- ações ---------- */
  function adicionar(codigo) {
    if (estado.itens.some(function (i) { return i.codigo === codigo; })) {
      abrir(true);
      return;
    }
    var codigos = estado.itens.map(function (i) { return i.codigo; }).concat([codigo]);

    pedir('/carrinho', { codigos: codigos }).then(function (r) {
      estado.itens = r.itens.map(function (i) {
        return {
          codigo: i.codigo, nome: i.nome,
          tamanho: i.tamanho, preco: i.preco, expira: i.expira
        };
      });
      estado.subtotal = r.subtotal;
      estado.token = (r.itens[0] && r.itens[0].token) || estado.token;
      estado.frete = null;
      salvar();
      abrir(true);
    }).catch(function (e) {
      /* API fora do ar (ainda não publicada, ou instabilidade):
         não deixa o cliente sem saída — leva para o WhatsApp com a peça. */
      var peca = document.querySelector('[data-modelo="' + codigo + '"] .produto__nome');
      var nome = peca ? peca.textContent : codigo;
      window.location.href = 'https://wa.me/5541999530292?text=' +
        encodeURIComponent('Atinsá — quero comprar: ' + nome + ' (' + codigo + ')');
    });
  }

  function remover(codigo) {
    estado.itens = estado.itens.filter(function (i) { return i.codigo !== codigo; });
    estado.subtotal = estado.itens.reduce(function (s, i) { return s + i.preco; }, 0);
    estado.frete = null;
    if (!estado.itens.length) estado.token = '';
    salvar();
    pedir('/carrinho/soltar', { codigos: [codigo] }).catch(function () {});
    desenhar();
  }

  function cotarFrete() {
    var campo = document.querySelector('[data-carrinho-cep]');
    var cep = (campo.value || '').replace(/\D/g, '');
    var alvo = document.querySelector('[data-carrinho-fretes]');
    if (cep.length !== 8) {
      alvo.innerHTML = '<p class="carrinho__erro">Informe um CEP com 8 números.</p>';
      return;
    }
    alvo.innerHTML = '<p class="carrinho__carregando">Calculando o frete…</p>';

    pedir('/frete', { cep: cep }).then(function (r) {
      if (!r.opcoes || !r.opcoes.length) {
        alvo.innerHTML = '<p class="carrinho__erro">Sem transportadora para este CEP. Fale com a gente no WhatsApp.</p>';
        return;
      }
      estado.cep = cep;
      estado.frete = r.opcoes[0];
      salvar();
      alvo.innerHTML = r.opcoes.map(function (o, k) {
        return '<label class="carrinho__frete">' +
          '<input type="radio" name="frete" value="' + k + '"' + (k === 0 ? ' checked' : '') + '>' +
          '<span class="carrinho__frete-nome">' + o.nome + '</span>' +
          '<span class="carrinho__frete-prazo">' + (o.prazo ? o.prazo + ' dias' : '') + '</span>' +
          '<strong>' + reais(o.preco) + '</strong>' +
        '</label>';
      }).join('');
      alvo.querySelectorAll('input[name="frete"]').forEach(function (inp) {
        inp.addEventListener('change', function () {
          estado.frete = r.opcoes[Number(inp.value)];
          salvar();
          desenhar();
        });
      });
      desenhar();
    }).catch(function (e) {
      alvo.innerHTML = '<p class="carrinho__erro">Não foi possível calcular agora. ' + e.message + '</p>';
    });
  }

  function finalizar() {
    if (!estado.itens.length) return;
    if (!estado.frete) {
      aviso('Calcule o frete antes de finalizar.');
      var campo = document.querySelector('[data-carrinho-cep]');
      if (campo) campo.focus();
      return;
    }
    /* abre a tela de pagamento DENTRO da loja (js/pagamento.js).
       Antes daqui a gente mandava direto para o Checkout Pro e o cliente
       caía na tela "entre na sua conta Mercado Pago" — o que afastava quem
       só queria pagar com Pix. */
    if (window.AtinsaPagamento && window.AtinsaPagamento.abrir) {
      window.AtinsaPagamento.abrir({
        itens: estado.itens.map(function (i) {
          return { codigo: i.codigo, preco: i.preco };
        }),
        reserva: estado.token,
        frete: estado.frete,
        total: (estado.itens.reduce(function (s, i) {
          return s + Number(i.preco);
        }, 0) + Number(estado.frete.preco || 0)).toFixed(2)
      });
      return;
    }

    /* reserva: se a tela nova nao carregar, cai no Checkout Pro */
    var b = document.querySelector('[data-carrinho-finalizar]');
    b.disabled = true;
    b.textContent = 'Abrindo o pagamento…';

    pedir('/checkout', {
      codigos: estado.itens.map(function (i) { return i.codigo; }),
      reserva: estado.token,
      freteEscolhido: estado.frete
    }).then(function (r) {
      if (!r.link) throw new Error('pagamento sem link');
      window.location.href = r.link;
    }).catch(function (e) {
      b.disabled = false;
      b.textContent = 'Finalizar compra';
      aviso('Não foi possível abrir o pagamento. ' + e.message);
    });
  }

  function aviso(texto) {
    var el = document.querySelector('[data-carrinho-reserva]');
    if (!el) { alert(texto); return; }
    el.hidden = false;
    el.textContent = texto;
    el.setAttribute('data-expirada', '1');
  }

  /* ---------- ligação com os botões ---------- */
  function ligarBotoes() {
    document.querySelectorAll('[data-comprar]').forEach(function (b) {
      if (b.getAttribute('data-ligado') === '1') return;
      b.setAttribute('data-ligado', '1');
      var codigo = b.getAttribute('data-codigo') ||
                   (b.closest('[data-codigo]') && b.closest('[data-codigo]').getAttribute('data-codigo')) ||
                   b.getAttribute('data-modelo');
      b.addEventListener('click', function (e) {
        e.preventDefault();
        if (b.getAttribute('data-sem-api') === '1') {
          var card = b.closest('article');
          var nome = card && card.querySelector('.produto__nome');
          window.location.href = 'https://wa.me/5541999530292?text=' +
            encodeURIComponent('Atinsá — quero comprar: ' +
              (nome ? nome.textContent : codigo) + ' (' + codigo + ')');
          return;
        }
        if (b.getAttribute('data-esgotado') === '1' || !codigo) {
          window.location.href = 'https://wa.me/5541999530292';
          return;
        }
        if (window.atinsaTrack) window.atinsaTrack('AddToCart', { content_ids: [codigo] });
        adicionar(codigo);
      });
    });
  }

  function botaoFlutuante() {
    if (document.querySelector('[data-abrir-carrinho]')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'carrinho-flutuante';
    b.setAttribute('data-abrir-carrinho', '');
    b.setAttribute('data-vazio', '1');
    b.setAttribute('aria-label', 'Abrir carrinho');
    b.innerHTML = '<span aria-hidden="true">Carrinho</span> <span class="carrinho-flutuante__conta" data-carrinho-conta>0</span>';
    b.addEventListener('click', function () { abrir(true); });
    document.body.appendChild(b);
  }

  /* A contagem de cada card vem do servidor: número fixo no HTML ficaria
     errado na primeira venda. Se a API não responder, mantém o texto atual. */
  function atualizarEstoque() {
    fetch(API + '/pecas').then(function (r) { return r.json(); }).then(function (d) {
      var porModelo = {};
      (d.pecas || []).forEach(function (p) {
        if (p.disponivel) porModelo[p.modelo] = (porModelo[p.modelo] || 0) + 1;
      });
      document.querySelectorAll('[data-modelo]').forEach(function (card) {
        var mod = card.getAttribute('data-modelo');
        var qtd = card.querySelector('.produto__qtd');
        if (!qtd || !mod) return;
        var n = porModelo[mod] || 0;
        var txt = n === 0 ? 'Esgotado no momento'
                : n === 1 ? '1 peça em estoque'
                : n + ' peças em estoque';
        qtd.textContent = txt;
        if (n === 0) {
          card.setAttribute('data-esgotado', '1');
          var b = card.querySelector('[data-comprar]');
          if (b) { b.textContent = 'Avise-me'; b.setAttribute('data-esgotado', '1'); }
        }
        if (n > 0 && n <= 2) qtd.classList.add('produto__qtd--poucas');
      });
    }).catch(function () {
      /* sem API: mantém o texto do HTML e deixa o botão levar ao WhatsApp */
      document.querySelectorAll('[data-comprar]').forEach(function (b) {
        b.setAttribute('data-sem-api', '1');
      });
    });
  }

  function iniciar() {
    montarGaveta();
    carregar();
    botaoFlutuante();
    ligarBotoes();
    atualizarBotao();
    atualizarEstoque();

    var t = setInterval(function () {
      if (estado.itens.length) desenhar();
    }, 30000);
    if (t.unref) t.unref();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

  window.AtinsaCarrinho = { adicionar: adicionar, abrir: abrir, estado: estado };
})();
