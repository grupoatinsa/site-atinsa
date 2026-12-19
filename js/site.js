/* =====================================================================
   ATINSÁ · Produtora Cultural — scripts do site
   Sem dependências externas. Funciona sem build.

   1. menu lateral (gaveta)
   2. popup de cookies (LGPD)
   3. filtros de catálogo
   4. ano no rodapé
   5. validação e envio dos formulários
   6. destaque do item atual no menu
   ===================================================================== */

(function () {
  'use strict';

  /* ---------- 1. MENU LATERAL (§06) ---------- */
  function iniciarGaveta() {
    var gaveta = document.querySelector('[data-gaveta]');
    if (!gaveta) return;

    var abrir = document.querySelectorAll('[data-abrir-menu]');
    var fechar = gaveta.querySelectorAll('[data-fechar-menu]');
    var primeiroLink = gaveta.querySelector('a, button');

    function setAberto(v) {
      gaveta.setAttribute('data-aberto', v ? '1' : '0');
      document.body.style.overflow = v ? 'hidden' : '';
      if (v && primeiroLink) primeiroLink.focus();
    }

    abrir.forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.preventDefault();
        setAberto(true);
      });
    });

    fechar.forEach(function (b) {
      b.addEventListener('click', function () { setAberto(false); });
    });

    // fecha no Esc
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && gaveta.getAttribute('data-aberto') === '1') {
        setAberto(false);
      }
    });

    // fecha ao clicar num link interno
    gaveta.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setAberto(false); });
    });
  }

  /* ---------- 2. POPUP DE COOKIES (§06) ---------- */
  function iniciarCookies() {
    var caixa = document.querySelector('[data-cookies]');
    if (!caixa) return;

    var CHAVE = 'atinsa.cookies.v1';

    function guardado() {
      try { return localStorage.getItem(CHAVE); } catch (e) { return 'erro'; }
    }

    function gravar(v) {
      try { localStorage.setItem(CHAVE, v); } catch (e) { /* modo privado */ }
    }

    // se o navegador bloqueia storage, ainda assim não insistimos na tela
    if (guardado() === null) {
      caixa.setAttribute('data-aberto', '1');
    }

    caixa.querySelectorAll('[data-cookie-acao]').forEach(function (b) {
      b.addEventListener('click', function () {
        gravar(b.getAttribute('data-cookie-acao'));
        caixa.setAttribute('data-aberto', '0');
      });
    });
  }

  /* ---------- 3. FILTROS DE CATÁLOGO ---------- */
  function iniciarFiltros() {
    var grupos = document.querySelectorAll('[data-filtros]');
    if (!grupos.length) return;

    grupos.forEach(function (grupo) {
      var alvoSel = grupo.getAttribute('data-filtros');
      var alvo = document.querySelector(alvoSel);
      if (!alvo) return;

      var itens = Array.prototype.slice.call(alvo.querySelectorAll('[data-cat]'));
      var contador = document.querySelector(grupo.getAttribute('data-contador') || '');

      function aplicar(cat) {
        var visiveis = 0;
        itens.forEach(function (el) {
          var cats = (el.getAttribute('data-cat') || '').split(' ');
          var mostra = (cat === 'todos' || cats.indexOf(cat) !== -1);
          el.style.display = mostra ? '' : 'none';
          if (mostra) visiveis++;
        });
        if (contador) {
          contador.textContent = visiveis + (visiveis === 1 ? ' item' : ' itens');
        }
      }

      grupo.querySelectorAll('[data-filtro]').forEach(function (b) {
        b.addEventListener('click', function () {
          grupo.querySelectorAll('[data-filtro]').forEach(function (o) {
            o.setAttribute('aria-pressed', 'false');
          });
          b.setAttribute('aria-pressed', 'true');
          aplicar(b.getAttribute('data-filtro'));
        });
      });

      var inicial = grupo.querySelector('[aria-pressed="true"]');
      aplicar(inicial ? inicial.getAttribute('data-filtro') : 'todos');
    });
  }

  /* ---------- 4. ANO NO RODAPÉ ---------- */
  function iniciarAno() {
    document.querySelectorAll('[data-ano]').forEach(function (el) {
      el.textContent = new Date().getFullYear();
    });
  }

  /* ---------- 5. FORMULÁRIOS ---------- */
  function iniciarFormularios() {
    document.querySelectorAll('[data-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        // se o form não tem action real, evitamos recarregar
        var acao = form.getAttribute('action');
        var tipo = form.getAttribute('data-form');

        if (!acao || acao === '#') {
          e.preventDefault();
          var ok = form.querySelector('[data-ok]');
          if (ok) {
            ok.hidden = false;
            ok.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          form.reset();
          return;
        }

        // com action: monta mensagem de WhatsApp quando for o caso
        if (tipo === 'whatsapp') {
          e.preventDefault();
          var dados = new FormData(form);
          var linhas = [];
          dados.forEach(function (v, k) {
            if (String(v).trim()) linhas.push(k + ': ' + v);
          });
          var numero = form.getAttribute('data-numero') || '5541999530292';
          var url = 'https://wa.me/' + numero + '?text=' + encodeURIComponent(linhas.join('\n'));
          window.open(url, '_blank', 'noopener');
        }
      });
    });
  }

  /* ---------- 6. MENU ATUAL ---------- */
  function iniciarMenuAtual() {
    var atual = location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('[data-menu] a').forEach(function (a) {
      var href = (a.getAttribute('href') || '').split('#')[0];
      if (href && href === atual) a.setAttribute('aria-current', 'page');
    });
  }

  /* ---------- início ---------- */
  function iniciar() {
    iniciarGaveta();
    iniciarCookies();
    iniciarFiltros();
    iniciarAno();
    iniciarFormularios();
    iniciarMenuAtual();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
