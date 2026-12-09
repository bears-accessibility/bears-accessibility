/* BEARS – Settings → BEARS page: mode switch and model test buttons. */
document.addEventListener( 'DOMContentLoaded', function () {
	var t = window.bearsSettings.strings;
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
			out.className = 'bears-test-result';
			out.textContent = t.testing;
			button.disabled = true;
			wp.apiFetch( { path: window.bearsSettings.path, method: 'POST', data: { capability: button.dataset.capability, model: model } } )
				.then( function ( results ) {
					out.innerHTML = '';
					results.forEach( function ( r ) {
						var line = document.createElement( 'div' );
						line.className = r.ok ? 'bears-ok' : 'bears-fail';
						line.textContent = r.ok
							? '✓ ' + ( r.used || r.tried ) + ' – ' + t.ok + ' (' + ( r.ms / 1000 ).toFixed( 1 ) + ' s)' + ( r.answer ? ' – "' + r.answer + '"' : '' )
							: '✗ ' + r.tried + ' – ' + t.failed + ': ' + r.message;
						out.appendChild( line );
					} );
				} )
				.catch( function ( e ) { out.className = 'bears-test-result bears-fail'; out.textContent = e.message || t.failed; } )
				.finally( function () { button.disabled = false; } );
		} );
	} );
} );
