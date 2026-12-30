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

  /* ---------- 7. BANNER RANDÔMICO ---------- */
  function iniciarHero() {
    var hero = document.querySelector('[data-hero]');
    if (!hero) return;

    var slides = Array.prototype.slice.call(hero.querySelectorAll('.hero__slide'));
    /* as fotos de fundo ficam fora dos slides (presas ao <section>) para
       cobrir o banner inteiro; aqui so as coletamos. */
    var fundos = Array.prototype.slice.call(hero.querySelectorAll('[data-hero-bg]'));
    if (fundos.length) { fundos[0].classList.add('is-ativa'); }
    if (slides.length < 2) return;

    var caixaPontos = hero.querySelector('[data-hero-pontos]');
    var atual = 0;
    var timer = null;
    var INTERVALO = 7000;

    // monta os indicadores a partir dos slides
    slides.forEach(function (slide, i) {
      var rotulo = slide.getAttribute('data-slide') || ('destaque ' + (i + 1));
      var b = document.createElement('button');
      b.className = 'hero__ponto';
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      b.setAttribute('aria-label', 'Ver ' + rotulo);
      if (i === 0) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', function () {
        mostrar(i);
        reiniciar();
      });
      if (caixaPontos) caixaPontos.appendChild(b);
    });

    var pontos = caixaPontos ? caixaPontos.querySelectorAll('.hero__ponto') : [];

    // setas laterais
    var setaAnterior = hero.querySelector('[data-hero-anterior]');
    var setaProxima = hero.querySelector('[data-hero-proxima]');
    if (setaAnterior) {
      setaAnterior.addEventListener('click', function () {
        mostrar((atual - 1 + slides.length) % slides.length);
        reiniciar();
      });
    }
    if (setaProxima) {
      setaProxima.addEventListener('click', function () {
        mostrar((atual + 1) % slides.length);
        reiniciar();
      });
    }

    // setas do teclado, apenas quando o foco está dentro do banner
    hero.addEventListener('keydown', function (e) {
      if (!hero.contains(document.activeElement)) return;
      if (e.key === 'ArrowLeft') {
        mostrar((atual - 1 + slides.length) % slides.length);
        reiniciar();
      } else if (e.key === 'ArrowRight') {
        mostrar((atual + 1) % slides.length);
        reiniciar();
      }
    });

    function mostrar(i) {
      slides.forEach(function (s, n) {
        s.classList.toggle('is-ativo', n === i);
      });
      Array.prototype.forEach.call(pontos, function (p, n) {
        p.setAttribute('aria-selected', n === i ? 'true' : 'false');
        if (n === i) { p.setAttribute('aria-current', 'true'); }
        else { p.removeAttribute('aria-current'); }
      });
      /* a foto de fundo acompanha o slide; se o numero de fotos nao casar
         com o de slides, a primeira fica (nunca um banner sem imagem). */
      if (fundos.length) {
        var alvo = fundos[i] || fundos[0];
        fundos.forEach(function (b) { b.classList.toggle('is-ativa', b === alvo); });
      }
      atual = i;
    }

    function proximo() {
      mostrar((atual + 1) % slides.length);
    }

    function reiniciar() {
      if (timer) clearInterval(timer);
      timer = setInterval(proximo, INTERVALO);
    }

    // pausa quando a aba não está visível, para não "pular" slides à toa
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (timer) clearInterval(timer);
      } else {
        reiniciar();
      }
    });

    // pausa com o mouse sobre o banner
    hero.addEventListener('mouseenter', function () {
      if (timer) clearInterval(timer);
    });
    hero.addEventListener('mouseleave', reiniciar);

    // respeita quem pediu menos movimento: não troca sozinho
    var semMovimento = window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // sorteia o primeiro slide, para cada visita começar num destaque diferente
    var inicial = Math.floor(Math.random() * slides.length);
    mostrar(inicial);

    if (!semMovimento) reiniciar();
  }

  /* ---------- início ---------- */
  function iniciar() {
    iniciarGaveta();
    iniciarCookies();
    iniciarFiltros();
    iniciarAno();
    iniciarFormularios();
    iniciarMenuAtual();
    iniciarHero();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
