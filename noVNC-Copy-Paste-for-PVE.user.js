// ==UserScript==
// @name         Copy/paste for PVE noVNC console
// @namespace    https://github.com/mariuszkrzaczkowski/noVNC-Copy-Paste-in-Proxmox-PVE
// @version      1.0.5
// @description  Copy/paste clipboard text into a noVNC console viewer window (Proxmox PVE, OVH Public Cloud)
// @author       Mariusz Krzaczkowski
// @license      MIT
// @homepageURL  https://github.com/mariuszkrzaczkowski/noVNC-Copy-Paste-in-Proxmox-PVE
// @supportURL   https://github.com/mariuszkrzaczkowski/noVNC-Copy-Paste-in-Proxmox-PVE/issues
// @source       https://github.com/mariuszkrzaczkowski/noVNC-Copy-Paste-in-Proxmox-PVE
// @updateURL    https://raw.githubusercontent.com/mariuszkrzaczkowski/noVNC-Copy-Paste-in-Proxmox-PVE/main/noVNC-Copy-Paste-for-PVE.user.js
// @downloadURL  https://raw.githubusercontent.com/mariuszkrzaczkowski/noVNC-Copy-Paste-in-Proxmox-PVE/main/noVNC-Copy-Paste-for-PVE.user.js
// @match        https://*.cloud.ovh.net/*
// @include      /^.*novnc.*/
// @include      /^https?:\/\/[^/]+\/(.*\/)?vnc_lite\.html.*$/
// @require      https://code.jquery.com/jquery-4.0.0.min.js#sha256=39a546ea9ad97f8bfaf5d3e0e8f8556adb415e470e59007ada9759dce472adaa
// @grant        none
// ==/UserScript==
/* eslint-env jquery */

// Odstęp (ms) między kolejnymi znakami. 1ms bywa zbyt szybkie i część
// zdarzeń jest gubiona/duplikowana - 15-20ms jest zwykle bezpieczniejsze.
const delay = 15;

(function () {
	'use strict';

	// Znaki, które nie mają swojej dosłownej reprezentacji jako "key"
	// w standardzie KeyboardEvent - trzeba je zmapować na nazwę klawisza.
	const specialKeys = {
		'\n': 'Enter',
		'\r': 'Enter',
		'\t': 'Tab',
		'\b': 'Backspace'
	};

	// Znaki wymagające Shift (US layout). Wielkie litery + typowe znaki
	// spod Shift na klawiaturze amerykańskiej.
	const shiftChars = /[A-Z!@#$%^&*()_+{}:"<>?~|]/;

	function sendKey(el, char) {
		const key = specialKeys[char] || char;
		const needsShift = shiftChars.test(char);

		if (needsShift) {
			el.dispatchEvent(
				new KeyboardEvent('keydown', {
					key: 'Shift',
					code: 'ShiftLeft',
					keyCode: 16,
					shiftKey: true
				})
			);
		}

		// keydown i keyup dla właściwego znaku - bez keyup część aplikacji
		// (i sam noVNC bywa) gubi lub "zapamiętuje" klawisz jako wciśnięty.
		el.dispatchEvent(new KeyboardEvent('keydown', { key: key, shiftKey: needsShift }));
		el.dispatchEvent(new KeyboardEvent('keyup', { key: key, shiftKey: needsShift }));

		if (needsShift) {
			el.dispatchEvent(
				new KeyboardEvent('keyup', {
					key: 'Shift',
					code: 'ShiftLeft',
					keyCode: 16,
					shiftKey: false
				})
			);
		}
	}

	window.sendString = function (text) {
		var el = document.getElementById('canvas-id');
		if (!el) {
			console.warn('noVNC canvas not found - is the page ready?');
			return;
		}

		// Normalizacja Windowsowych końców linii (\r\n), żeby Enter nie
		// został wysłany podwójnie dla każdej nowej linii.
		const chars = text.replace(/\r\n/g, '\n').split('');

		// Każdy znak dostaje swój WŁASNY, rosnący opóźnienie - dzięki temu
		// znaki są wysyłane po kolei, a nie wszystkie naraz.
		chars.forEach((x, i) => {
			setTimeout(() => sendKey(el, x), delay * (i + 1));
		});
	};

	$(document).ready(function () {
		console.log('Starting...... ');
		// Canvas noVNC (np. OVH vnc_lite.html) tworzony jest dopiero po
		// nawiązaniu połączenia - czekamy aż się pojawi zamiast stałego 1s.
		let tries = 0;
		const waitForCanvas = setInterval(() => {
			const $canvas = $('canvas').first();
			if (!$canvas.length) {
				if (++tries > 60) {
					clearInterval(waitForCanvas);
					console.warn('noVNC canvas not found');
				}
				return;
			}
			clearInterval(waitForCanvas);
			console.log('Starting up noVNC Copy/Paste (Proxmox / OVH)');
			$canvas.attr('id', 'canvas-id');
			// mouseup instead of mousedown: noVNC captures the mouse on mousedown,
			// and a prompt() opened before mouseup would leave the button stuck.
			const pasteFromClipboard = () => {
				navigator.clipboard
					.readText()
					.catch((err) => {
						// Clipboard API blocked (cross-origin iframe, Firefox, denied permission)
						console.warn('Clipboard read failed, using prompt()', err);
						return prompt('Wklej tekst do wysłania do konsoli:');
					})
					.then((text) => {
						if (text) window.sendString(text);
					});
			};
			$canvas.on('mouseup', (e) => {
				if (e.button == 2) {
					// Right Click
					e.preventDefault(); // nie pokazuj menu kontekstowego przeglądarki
					pasteFromClipboard();
				}
			});
			// wyłącz natywne menu kontekstowe na canvasie, żeby prawy klik działał czysto jako "wklej"
			$canvas.on('contextmenu', (e) => e.preventDefault());

			// Paste button - the remote cursor hides the local one over the canvas
			$('<button type="button">📋 Wklej</button>')
				.css({
					position: 'fixed',
					right: '10px',
					bottom: '10px',
					zIndex: 99999,
					padding: '6px 12px',
					font: 'bold 13px sans-serif',
					cursor: 'pointer',
					opacity: 0.85
				})
				.on('click', () => {
					pasteFromClipboard();
					$canvas.trigger('focus');
				})
				.appendTo('body');
		}, 500);
	});
})();
