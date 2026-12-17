/* BEARS – Settings → BEARS page: mode switch and model test buttons. */
document.addEventListener( 'DOMContentLoaded', function () {
	var t = window.bearsSettings.strings;

	/* Small status label next to the Test button (one line, the row keeps its height). */
	function badge( r, showModel ) {
		var b = document.createElement( 'span' );
		b.className = 'bears-badge ' + ( r.ok ? 'bears-badge--ok' : 'bears-badge--fail' );
		b.textContent = r.ok
			? '✓ ' + t.badgeOk + ( showModel && r.used ? ' · ' + r.used : '' ) + ( r.ms ? ' · ' + ( r.ms / 1000 ).toFixed( 1 ) + ' s' : '' )
			: '✗ ' + t.badgeFail;
		if ( r.ok && r.used ) {
			b.title = r.used + ( r.answer ? ' – "' + r.answer + '"' : '' );
		}
		return b;
	}

	/* Where the notice goes: a full-width row under the table row, or right after the button. */
	function noticeHost( button ) {
		return button.closest( 'tr' ) || button.parentNode;
	}
	function clearNotice( button ) {
		var row = button.closest( 'tr' );
		var next = row ? row.nextElementSibling : button.parentNode.querySelector( '.bears-test-notice' );
		if ( next && next.classList.contains( 'bears-test-notice' ) ) {
			next.remove();
		}
	}
	/* WordPress inline notice; the provider's full text only on request. */
	function showNotice( button, type, text, details ) {
		var box = document.createElement( 'div' );
		box.className = 'notice notice-' + type + ' inline bears-test-box';
		var p = document.createElement( 'p' );
		p.textContent = text;
		box.appendChild( p );
		if ( details ) {
			var more = document.createElement( 'details' );
			var sum = document.createElement( 'summary' );
			sum.textContent = t.details;
			var pre = document.createElement( 'p' );
			pre.className = 'bears-test-details';
			pre.textContent = details;
			more.appendChild( sum );
			more.appendChild( pre );
			box.appendChild( more );
		}
		var row = button.closest( 'tr' );
		if ( row ) {
			var tr = document.createElement( 'tr' );
			tr.className = 'bears-test-notice';
			var td = document.createElement( 'td' );
			td.colSpan = row.children.length;
			td.appendChild( box );
			tr.appendChild( td );
			row.after( tr );
		} else {
			box.classList.add( 'bears-test-notice' );
			noticeHost( button ).insertBefore( box, button.nextElementSibling ? button.nextElementSibling.nextSibling : null );
		}
	}
	document.querySelectorAll( 'input[name$="[mode]"]' ).forEach( function ( radio ) {
		radio.addEventListener( 'change', function () {
			document.getElementById( 'bears-auto' ).hidden = radio.value !== 'auto';
			document.getElementById( 'bears-custom' ).hidden = radio.value !== 'custom';
		} );
	} );
	document.querySelectorAll( '.bears-test' ).forEach( function ( button ) {
		button.addEventListener( 'click', function () {
			var out = button.nextElementSibling;
			var model = button.dataset.select ? document.getElementById( button.dataset.select ).value : '';
			if ( button.dataset.select && ! model ) { out.textContent = t.choose; return; }
			// While testing, the button itself says so (WordPress "updating-message" spinner);
			// the result appears below it when it is ready.
			out.className = 'bears-test-result';
			out.textContent = '';
			clearNotice( button );
			var label = button.textContent;
			button.textContent = t.testing;
			button.classList.add( 'updating-message' );
			button.setAttribute( 'aria-disabled', 'true' );
			button.disabled = true;
			wp.apiFetch( { path: window.bearsSettings.path, method: 'POST', data: { capability: button.dataset.capability, model: model } } )
				.then( function ( results ) {
					// The last attempt decides; earlier ones (a retired model) only add a note.
					var r = results[ results.length - 1 ] || { ok: false, message: t.failed };
					// Automatic selection: say which model answered.
					out.appendChild( badge( r, ! button.dataset.select ) );
					var notes = results.map( function ( x ) { return x.note; } ).filter( Boolean );
					if ( ! r.ok ) {
						showNotice( button, 'error', r.summary || r.message, r.summary && r.message !== r.summary ? r.message : '' );
					} else if ( notes.length ) {
						showNotice( button, 'info', notes.join( ' ' ), '' );
					}
				} )
				.catch( function ( e ) { out.appendChild( badge( { ok: false } ) ); showNotice( button, 'error', e.message || t.failed, '' ); } )
				.finally( function () {
					button.textContent = label;
					button.classList.remove( 'updating-message' );
					button.removeAttribute( 'aria-disabled' );
					button.disabled = false;
				} );
		} );
	} );
} );
