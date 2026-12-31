/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Pagina Controle: transforma toques e texto em relatorios de teclado e mouse USB.
   O servico mifi-hid, no modem, so repassa os bytes. */
'use strict';

/* ---- mapas de teclado: caractere -> [modificadores, tecla] ou lista deles ---- */
const MAPAS = (() => {
	const S = 2, base = {}, us = {}, br = {};
	for (let i = 0; i < 26; i++) {
		base[String.fromCharCode(97 + i)] = [[0, 4 + i]];
		base[String.fromCharCode(65 + i)] = [[S, 4 + i]];
	}
	'1234567890'.split('').forEach((c, i) => base[c] = [[0, 30 + i]]);
	base[' '] = [[0, 44]]; base['\n'] = [[0, 40]]; base['\t'] = [[0, 43]];
	const par = (m, a, b, teclas) => teclas.forEach((t, i) => { if (a[i] !== ' ') m[a[i]] = [[0, t]]; if (b[i] !== ' ') m[b[i]] = [[S, t]]; });
	const faixa = (a, n) => Array.from({ length: n }, (_, i) => a + i);
	Object.assign(us, base); Object.assign(br, base);
	par(us, '          ', '!@#$%^&*()', faixa(30, 10));
	par(us, '-=[]\\', '_+{}|', faixa(45, 5));
	par(us, ";'`,./", ':"~<>?', faixa(51, 6));
	/* ABNT2: as teclas de acento sao mortas e pedem a letra ou um espaco em seguida */
	par(br, '          ', '!@#$% &*()', faixa(30, 10));
	par(br, '-=', '_+', [45, 46]);
	par(br, '[]\\', '{}|', [48, 49, 100]);
	par(br, "ç',.;/", 'Ç"<>:?', [51, 53, 54, 55, 56, 135]);
	const morta = { '´': [0, 47], '`': [S, 47], '~': [0, 52], '^': [S, 52], '¨': [S, 35] };
	for (const m in morta) br[m] = [morta[m], [0, 44]];
	const junta = (ac, letras, com) => letras.split('').forEach((l, i) => br[com[i]] = [morta[ac], base[l][0]]);
	junta('´', 'aeiouyAEIOUY', 'áéíóúýÁÉÍÓÚÝ'); junta('`', 'aeiouAEIOU', 'àèìòùÀÈÌÒÙ');
	junta('~', 'aonAON', 'ãõñÃÕÑ'); junta('^', 'aeiouAEIOU', 'âêîôûÂÊÎÔÛ'); junta('¨', 'aeiouAEIOU', 'äëïöüÄËÏÖÜ');
	return { us, br };
})();
/* o que o teclado do celular troca sozinho */
const TROCA = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u00a0': ' ' };

function traduz(texto, mapa) {
	const teclas = [], fora = [];
	for (const c0 of texto.normalize('NFC')) for (const c of (TROCA[c0] ?? c0)) {
		const t = MAPAS[mapa][c];
		if (t) teclas.push(...t); else fora.push(c0);
	}
	return { teclas, fora };
}
/* quanto apagar e o que digitar para ir de um texto ao outro */
function diferenca(de, para) {
	const a = [...de], b = [...para];
	let i = 0;
	while (i < a.length && i < b.length && a[i] === b[i]) i++;
	return { apaga: a.length - i, digita: b.slice(i).join('') };
}
if (typeof module !== 'undefined') module.exports = { traduz, diferenca, MAPAS };
else (() => {

const $ = (s) => document.querySelector(s), corpo = document.body;
const guarda = (k, v) => { try { if (v === undefined) return localStorage.getItem('controle.' + k); localStorage.setItem('controle.' + k, v); } catch (e) { return null; } };
const conf = { mapa: guarda('mapa') === 'br' ? 'br' : 'us', veloz: Number(guarda('veloz')) || 1.5, natural: guarda('natural') !== '0' };

/* ---- conexao ---- */
let ws, vivo = false, espera = 500, estado = null, pedindo = 0, fimSessao = false;
function conecta() {
	if (fimSessao || (ws && ws.readyState < 2)) return;
	ws = new WebSocket('ws://' + location.hostname + ':8088/');
	ws.onopen = () => ws.send(corpo.dataset.sessao);
	ws.onmessage = (e) => {
		if (e.data.startsWith('ERR')) { fimSessao = e.data === 'ERR PASSWORD' ? 'senha' : 'sessao'; vivo = false; return mostra(); }
		const v = Object.fromEntries(e.data.split(' ').slice(1).map((p) => p.split('='))), m = { ligado: v.enabled === '1', usb: v.usb, mudando: v.switching === '1' };
		vivo = true; espera = 500; estado = m;
		if (pedindo && !m.mudando && Date.now() - pedindo > 1500) pedindo = 0;
		mostra();
	};
	ws.onclose = () => { vivo = false; mostra(); if (!fimSessao) { setTimeout(conecta, espera); espera = Math.min(espera * 2, 5000); } };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) conecta(); else soltaTudo(); });
function manda(bytes) {
	if (!vivo) return;
	for (let i = 0; i < bytes.length;) {   /* quadros de ate 8 kB, sem cortar um registro */
		let f = i;
		while (f < bytes.length && f - i < 8000) f += { 1: 9, 2: 5, 3: 2 }[bytes[f]];
		ws.send(new Uint8Array(bytes.slice(i, f))); i = f;
	}
}

let avisoAcao = null;
function aviso(titulo, texto, botao, acao) {
	corpo.dataset.tela = 'aviso';
	$('#aviso-titulo').textContent = titulo; $('#aviso-texto').textContent = texto;
	const b = $('#aviso-botao'); b.hidden = !botao; b.textContent = botao || ''; b.disabled = !acao; avisoAcao = acao;
}
function mostra() {
	const sit = (t, s) => { if ($('#situacao').textContent !== t) $('#situacao').textContent = t; corpo.dataset.sinal = s; };
	$('#desliga').hidden = !(vivo && estado.ligado);
	if (location.protocol === 'https:') {
		sit('Página segura não aceita', 'ruim');
		return aviso('Abra pelo endereço com http', 'O controle ainda não funciona por https. O painel vai pedir a senha de novo.', 'Abrir com http', () => location.href = 'http://' + location.hostname + location.pathname);
	}
	if (fimSessao === 'senha') { sit('Painel sem senha', 'ruim'); return aviso('Crie uma senha para o painel', 'Sem ela, qualquer pessoa no Wi-Fi do modem poderia controlar o computador.', 'Criar senha', () => location.href = corpo.dataset.senha); }
	if (fimSessao) { sit('Sessão encerrada', 'ruim'); return aviso('Sua sessão no painel terminou', 'Entre de novo para continuar.', 'Entrar', () => location.reload()); }
	if (!vivo) { sit(estado ? 'Reconectando' : 'Conectando ao modem', estado ? 'ruim' : ''); return aviso(estado ? 'O celular perdeu o modem' : 'Conectando ao modem', 'Confira se o celular está no Wi-Fi do modem. A página tenta de novo sozinha.'); }
	if (pedindo || estado.mudando) { sit('Mudando a porta USB', ''); return aviso(estado.ligado ? 'Quase pronto' : 'Um instante', 'O computador está reconhecendo o modem de novo.', 'Aguarde', null); }
	if (!estado.ligado) {
		sit('Teclado e mouse desligados', '');
		return aviso('Use o celular como teclado e mouse', 'O computador onde o modem está ligado vai enxergar os dois pela porta USB. A internet pelo cabo cai por um instante ao ligar.', 'Ligar teclado e mouse', () => muda(1));
	}
	corpo.dataset.tela = 'uso';
	if (estado.usb === 'ready') sit('Pronto', 'ok');
	else if (estado.usb === 'asleep') sit('O computador está dormindo', 'ruim');
	else sit('Nenhum computador na porta USB', 'ruim');
}
function muda(liga) { pedindo = Date.now(); manda([3, liga]); mostra(); setTimeout(() => { if (pedindo && estado && !estado.mudando) { pedindo = 0; mostra(); } }, 2500); }
$('#aviso-botao').onclick = () => avisoAcao && avisoAcao();

let tempoRecado;
function recado(t) { const r = $('#recado'); r.textContent = t; r.classList.add('visivel'); clearTimeout(tempoRecado); tempoRecado = setTimeout(() => r.classList.remove('visivel'), 3500); }
const treme = (ms) => { if (navigator.vibrate) navigator.vibrate(ms); };

/* ---- teclado ---- */
let mods = 0;
const tecla = (m, k) => [1, m, 0, k, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0];
function usaMods() { const m = mods; mods = 0; document.querySelectorAll('[data-mod]').forEach((b) => b.setAttribute('aria-pressed', 'false')); return m; }
function aperta(lista) { const m = usaMods(), b = []; lista.forEach(([mm, k], i) => b.push(...tecla(mm | (i ? 0 : m), k))); manda(b); }
document.querySelectorAll('[data-mod]').forEach((b) => b.onclick = () => {
	const v = Number(b.dataset.mod);
	if (mods & v) { mods &= ~v; b.setAttribute('aria-pressed', 'false'); if (v === 8) aperta([[8, 0]]); }   /* Win duas vezes abre o menu */
	else { mods |= v; b.setAttribute('aria-pressed', 'true'); if (v === 8) recado('Toque em outra tecla para combinar, ou em Win de novo para abrir o menu.'); }
	treme(6);
});
for (let i = 1; i <= 12; i++) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'F' + i; b.dataset.tecla = 57 + i; $('#efes').append(b); }
document.querySelectorAll('[data-tecla]').forEach((b) => {
	let rep, ini;
	const k = Number(b.dataset.tecla), vai = () => { aperta([[0, k]]); if (k === 40) limpa(); };
	const para = () => { clearTimeout(ini); clearInterval(rep); };
	b.addEventListener('pointerdown', (e) => { e.preventDefault(); vai(); treme(6); if (k >= 76 && k <= 82) ini = setTimeout(() => rep = setInterval(vai, 45), 400); });
	['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => b.addEventListener(t, para));
	b.addEventListener('click', (e) => { if (e.detail === 0) vai(); });   /* teclado e leitor de tela */
});
/* botoes nao tiram o foco do campo, para o teclado do celular nao fechar */
$('#teclas').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });

/* O campo guarda um calco invisivel no inicio: apagar o calco vira Backspace. */
const campo = $('#texto'), CALCO = '\u200b'.repeat(12);
let antes = CALCO, compondo = false, sujo = false;   /* sujo: o campo mostra algo que o computador nao recebeu como texto */
function limpa() { sujo = false; campo.value = CALCO; antes = CALCO; campo.setSelectionRange(CALCO.length, CALCO.length); }
campo.addEventListener('compositionstart', () => compondo = true);
campo.addEventListener('compositionend', () => { compondo = false; arruma(); });
function arruma() { if (!compondo && (sujo || !antes.startsWith(CALCO) || antes.length > 240 || antes.includes('\n'))) limpa(); }
campo.addEventListener('input', () => {
	const { apaga, digita } = diferenca(antes, campo.value); antes = campo.value;
	const { teclas, fora } = traduz(digita.replace(/\u200b/g, ''), conf.mapa), lista = [];
	for (let i = 0; i < apaga; i++) lista.push([0, 42]);
	lista.push(...teclas);
	sujo ||= fora.length > 0 || (mods & ~2) !== 0;
	if (lista.length) aperta(lista);
	if (fora.length) recado('Não enviei “' + [...new Set(fora)].join(' ') + '”: não existe no teclado ' + (conf.mapa === 'us' ? 'inglês. Se o computador usa ABNT2, mude em Ajustes.' : 'ABNT2.'));
	campo.scrollLeft = campo.scrollWidth; arruma();
});
$('#abre-teclado').onclick = () => {
	const abre = $('#teclas').hidden; $('#teclas').hidden = !abre;
	corpo.toggleAttribute('data-teclado', abre);
	$('#abre-teclado').setAttribute('aria-expanded', String(abre)); $('#abre-teclado span').textContent = abre ? 'Fechar teclado' : 'Teclado';
	if (abre) { limpa(); campo.focus(); limpa(); } else { usaMods(); campo.blur(); }
};
$('#abre-f').onclick = () => { const e = $('#efes'); e.hidden = !e.hidden; $('#abre-f').setAttribute('aria-expanded', String(!e.hidden)); };

/* ---- mouse ---- */
let botoes = 0, sx = 0, sy = 0, sr = 0, marcado = false;
const byte = (n) => n & 255;
function relata(dx, dy, r) { manda([2, botoes, byte(dx), byte(dy), byte(r)]); }
function descarrega() {
	marcado = false;
	let x = Math.trunc(sx), y = Math.trunc(sy), r = Math.trunc(sr); sx -= x; sy -= y; sr -= r;
	while (x || y || r) {
		const lim = (n) => Math.max(-127, Math.min(127, n)), a = lim(x), b = lim(y), c = lim(r);
		relata(a, b, c); x -= a; y -= b; r -= c;
	}
}
const agenda = () => { if (!marcado) { marcado = true; requestAnimationFrame(descarrega); } };
function botao(b, baixo) {
	descarrega(); botoes = baixo ? botoes | b : botoes & ~b; relata(0, 0, 0);
	document.querySelectorAll('[data-botao="' + b + '"]').forEach((e) => e.classList.toggle('baixo', baixo));
}
function clica(b) { const m = usaMods(); if (m) manda([1, m, 0, 0, 0, 0, 0, 0, 0]); botao(b, true); botao(b, false); if (m) manda([1, 0, 0, 0, 0, 0, 0, 0, 0]); treme(8); }
function soltaTudo() { botoes = 0; if (vivo) manda([1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0]); usaMods(); pad.classList.remove('segura'); document.querySelectorAll('.baixo').forEach((e) => e.classList.remove('baixo')); }
document.querySelectorAll('[data-botao]').forEach((e) => {
	const b = Number(e.dataset.botao);
	e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); e.setPointerCapture(ev.pointerId); const m = mods; if (m) clica(b); else { botao(b, true); treme(8); } });
	['pointerup', 'pointercancel'].forEach((t) => e.addEventListener(t, () => { if (botoes & b) botao(b, false); }));
	e.addEventListener('click', (ev) => { if (ev.detail === 0) clica(b); });
	e.addEventListener('contextmenu', (ev) => ev.preventDefault());
});

const pad = $('#pad'), dedos = new Map();
let toque = null, ultimoToque = 0, arrastando = false;
function onda(e) {
	const r = pad.getBoundingClientRect(), o = document.createElement('i');
	o.className = 'onda'; o.style.left = e.clientX - r.left + 'px'; o.style.top = e.clientY - r.top + 'px';
	o.addEventListener('animationend', () => o.remove()); setTimeout(() => o.remove(), 700); pad.append(o);
}
const rola = (dy) => { sr += (conf.natural ? dy : -dy) / 22; agenda(); };
pad.addEventListener('pointerdown', (e) => {
	if (e.button > 0) return;
	e.preventDefault(); pad.setPointerCapture(e.pointerId); pad.classList.add('usado');
	const barra = e.target.id === 'rolagem';
	dedos.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, barra });
	if (barra) $('#rolagem').classList.add('ativa'); else onda(e);
	if (dedos.size === 1) toque = { t: e.timeStamp, d: 0, n: 1, barra, segundo: e.timeStamp - ultimoToque < 260 };
	else if (toque) { toque.n = Math.max(toque.n, dedos.size); toque.barra ||= barra; }
});
pad.addEventListener('pointermove', (e) => {
	const d = dedos.get(e.pointerId); if (!d || !toque) return;
	const dx = e.clientX - d.x, dy = e.clientY - d.y, dt = Math.max(1, e.timeStamp - d.t);
	d.x = e.clientX; d.y = e.clientY; d.t = e.timeStamp; toque.d += Math.hypot(dx, dy);
	if (toque.barra) return rola(dy);
	if (dedos.size > 1) { if (toque.d > 8) rola(dy / dedos.size); return; }
	if (toque.n > 1) return;                                  /* sobrou um dedo de um gesto de dois */
	if (toque.d < 4) return;
	if (toque.segundo && !arrastando) { arrastando = true; botao(1, true); pad.classList.add('segura'); treme(12); }
	const g = conf.veloz * (0.8 + Math.min(1.6, Math.hypot(dx, dy) / dt * 0.9));   /* devagar = preciso */
	sx += dx * g; sy += dy * g; agenda();
});
function solta(e) {
	if (!dedos.delete(e.pointerId) || dedos.size) return;
	$('#rolagem').classList.remove('ativa');
	if (arrastando) { arrastando = false; botao(1, false); pad.classList.remove('segura'); }
	else if (e.type === 'pointerup' && toque && !toque.barra && toque.d < 10 && e.timeStamp - toque.t < 280) {
		clica(toque.n === 1 ? 1 : toque.n === 2 ? 2 : 4);
		ultimoToque = toque.n === 1 ? e.timeStamp : 0;
	}
	toque = null;
}
pad.addEventListener('pointerup', solta); pad.addEventListener('pointercancel', solta);
pad.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---- ajustes ---- */
const dlg = $('#ajustes');
$('#abre-ajustes').onclick = () => {
	dlg.querySelector('[value=' + conf.mapa + ']').checked = true; $('#veloz').value = conf.veloz; $('#natural').checked = conf.natural; $('#recado').classList.remove('visivel'); dlg.showModal();
};
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('change', () => {
	conf.mapa = dlg.querySelector('[name=mapa]:checked').value; conf.veloz = Number($('#veloz').value); conf.natural = $('#natural').checked;
	guarda('mapa', conf.mapa); guarda('veloz', conf.veloz); guarda('natural', conf.natural ? '1' : '0');
});
$('#desliga').onclick = () => { dlg.close(); soltaTudo(); muda(0); };

/* o iPhone nao encolhe a pagina quando o teclado abre */
if (window.visualViewport) {
	const ajusta = () => { corpo.style.height = visualViewport.height + 'px'; window.scrollTo(0, 0); };
	visualViewport.addEventListener('resize', ajusta); visualViewport.addEventListener('scroll', ajusta);
}
window.addEventListener('pagehide', soltaTudo);
mostra(); if (location.protocol !== 'https:') conecta();
})();
