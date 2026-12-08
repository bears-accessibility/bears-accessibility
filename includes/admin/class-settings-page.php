<?php
/**
 * Settings → BEARS: AI model preferences.
 *
 * WordPress 7.0 has no UI for provider/model priority (core ticket #65358);
 * without a preference the first matching model of the first registered
 * provider wins. This page lets the site owner either follow the automatic
 * chain (same models as the Media Library) or set an explicit, ordered list
 * per task type, chosen from the models of the connected providers.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\Admin;

use Bears\Accessibility\AI\Model_Catalog;
use Bears\Accessibility\AI\Rest_Controller;
use Bears\Accessibility\AI\Service;
use WP_Error;
use WP_REST_Request;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Settings_Page {

	const PAGE  = 'bears-accessibility';
	const GROUP = 'bears_accessibility';
	const SLOTS = 3; // preferred + 2 fallbacks

	public function __construct() {
		add_action( 'admin_menu', array( $this, 'add_page' ) );
		add_action( 'admin_init', array( $this, 'register_setting' ) );
		add_action( 'admin_post_bears_ai_refresh_models', array( $this, 'refresh_models' ) );
		add_action( 'admin_post_bears_ai_forget_learned', array( $this, 'forget_learned' ) );
		add_action( 'rest_api_init', array( $this, 'register_test_route' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( BEARS_ACCESSIBILITY_FILE ), array( $this, 'action_link' ) );
	}

	public function add_page(): void {
		$hook = add_options_page(
			'BEARS – Block Editor Accessibility Repair System',
			'BEARS',
			'manage_options',
			self::PAGE,
			array( $this, 'render' )
		);
		add_action( 'admin_print_scripts-' . $hook, array( $this, 'enqueue' ) );
	}

	public function action_link( array $links ): array {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'options-general.php?page=' . self::PAGE ) ) . '">' . esc_html__( 'Settings', 'bears-accessibility' ) . '</a>' );
		return $links;
	}

	public function register_setting(): void {
		register_setting(
			self::GROUP,
			Service::OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( $this, 'sanitize' ),
				'default'           => array(),
			)
		);
	}

	public function sanitize( $input ): array {
		$input = is_array( $input ) ? $input : array();
		$out   = array(
			'enabled'          => ! empty( $input['enabled'] ),
			'mode'             => ( $input['mode'] ?? '' ) === 'custom' ? 'custom' : 'auto',
			'fallback_to_auto' => ! empty( $input['fallback_to_auto'] ),
			'thorough_language' => ! empty( $input['thorough_language'] ),
			'auto_check_on_save' => ! empty( $input['auto_check_on_save'] ),
			'timeout_text'     => max( 10, min( 180, (int) ( $input['timeout_text'] ?? 45 ) ) ),
			'timeout_vision'   => max( 10, min( 180, (int) ( $input['timeout_vision'] ?? 75 ) ) ),
		);

		foreach ( array( 'text_models' => false, 'vision_models' => true ) as $key => $vision ) {
			$known  = Model_Catalog::keys( $vision );
			$models = array();
			foreach ( (array) ( $input[ $key ] ?? array() ) as $model ) {
				$model = sanitize_text_field( (string) $model );
				// Validate against the connected models; if the list could not be fetched, accept the format only.
				$valid = Model_Catalog::get()['providers'] ? in_array( $model, $known, true ) : (bool) preg_match( '/^[\w.\-]+::[\w.\-\/]+$/', $model );
				if ( $valid && ! in_array( $model, $models, true ) ) {
					$models[] = $model;
				}
			}
			$out[ $key ] = $models;
		}

		if ( 'custom' === $out['mode'] && ! $out['vision_models'] && ! $out['text_models'] ) {
			add_settings_error( Service::OPTION, 'bears_no_models', __( 'Custom mode needs at least one model. Automatic selection will be used until you choose one.', 'bears-accessibility' ), 'warning' );
		}
		return $out;
	}

	public function refresh_models(): void {
		check_admin_referer( 'bears_ai_refresh_models' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( '', 403 );
		}
		Model_Catalog::get( true );
		wp_safe_redirect( admin_url( 'options-general.php?page=' . self::PAGE . '&models-refreshed=1' ) );
		exit;
	}

	public function forget_learned(): void {
		check_admin_referer( 'bears_ai_forget_learned' );
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( '', 403 );
		}
		delete_option( 'bears_accessibility_ai_learned_models' );
		delete_option( 'bears_accessibility_no_temperature' );
		wp_safe_redirect( admin_url( 'options-general.php?page=' . self::PAGE ) );
		exit;
	}

	/* ---------- "Test" buttons ---------- */

	public function register_test_route(): void {
		register_rest_route(
			Rest_Controller::NAMESPACE_V1,
			'/settings/test',
			array(
				'methods'             => 'POST',
				'permission_callback' => static function () {
					return current_user_can( 'manage_options' );
				},
				'callback'            => array( $this, 'test' ),
			)
		);
	}

	/**
	 * Tests one model ("provider::model") or, with an empty model, the
	 * automatic chain (stops at the first model that answers).
	 */
	public function test( WP_REST_Request $request ) {
		if ( ! Service::is_client_present() ) {
			return new WP_Error( 'bears_ai_unavailable', __( 'The WordPress AI Client is not available (WordPress 7.0+ required).', 'bears-accessibility' ), array( 'status' => 501 ) );
		}
		$vision  = 'vision' === $request->get_param( 'capability' );
		$model   = sanitize_text_field( (string) $request->get_param( 'model' ) );
		$service = new Service();

		$attempts = $model
			? array( array( Service::to_preference( $model ) ) )
			: Service::model_attempts( $vision, array_merge( Service::settings(), array( 'mode' => 'auto' ) ) );

		$results = array();
		foreach ( array_slice( $attempts, 0, 3 ) as $preferences ) {
			$probe     = $service->probe( $preferences, $vision );
			$results[] = array_merge(
				$probe,
				array(
					'tried'  => $preferences ? implode( ', ', array_map( array( __CLASS__, 'label' ), self::connected_only( $preferences ) ) ) : __( 'WordPress default selection', 'bears-accessibility' ),
					'answer' => $probe['ok'] ? $probe['message'] : '',
				)
			);
			if ( $probe['ok'] ) {
				break;
			}
		}
		return rest_ensure_response( $results );
	}

	/**
	 * Only models of CONNECTED providers are shown (WordPress skips the others
	 * anyway); the first one is marked as the one that will be used.
	 * Returns '' if none of the models belongs to a connected provider.
	 */
	private static function attempt_html( array $attempt, array $catalog, bool $mark_first = true ): string {
		$connected = array_column( $catalog['providers'], 'id' );
		$labels    = array();
		foreach ( $attempt as $preference ) {
			if ( is_array( $preference ) && $connected && ! in_array( $preference[0], $connected, true ) ) {
				continue;
			}
			$labels[] = esc_html( self::label( $preference ) );
		}
		if ( ! $labels ) {
			return '';
		}
		$labels[0] = '<strong>' . $labels[0] . '</strong>' . ( $mark_first ? ' <span class="description">(' . esc_html__( 'used first', 'bears-accessibility' ) . ')</span>' : '' );
		return implode( ', ', $labels );
	}

	private static function connected_only( array $preferences ): array {
		$connected = array_column( Model_Catalog::get()['providers'], 'id' );
		if ( ! $connected ) {
			return $preferences;
		}
		$kept = array_filter(
			$preferences,
			static function ( $p ) use ( $connected ) {
				return ! is_array( $p ) || in_array( $p[0], $connected, true );
			}
		);
		return $kept ? array_values( $kept ) : $preferences;
	}

	public static function label( $preference ): string {
		return is_array( $preference ) ? implode( ' / ', $preference ) : (string) $preference;
	}

	public function enqueue(): void {
		wp_enqueue_script( 'wp-api-fetch' );
		wp_add_inline_script( 'wp-api-fetch', self::inline_js() );
		wp_add_inline_style( 'common', '.bears-models td{vertical-align:middle}.bears-test-result{margin-left:8px}.bears-ok{color:#008a20}.bears-fail{color:#b32d2e}.bears-auto-list li{margin:2px 0}' );
	}

	/* ---------- Page ---------- */

	public function render(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$settings = Service::settings();
		$catalog  = Model_Catalog::get();
		$learned  = get_option( 'bears_accessibility_ai_learned_models', array() );
		$name     = Service::OPTION;
		?>
		<div class="wrap">
			<h1>BEARS – Block Editor Accessibility Repair System</h1>

			<?php if ( ! Service::is_client_present() ) : ?>
				<div class="notice notice-warning"><p><?php esc_html_e( 'AI features need WordPress 7.0 or newer. The rule-based checks work without them.', 'bears-accessibility' ); ?></p></div>
			<?php endif; ?>
			<?php if ( isset( $_GET['models-refreshed'] ) ) : // phpcs:ignore WordPress.Security.NonceVerification.Recommended ?>
				<div class="notice notice-success is-dismissible"><p><?php esc_html_e( 'Model list refreshed.', 'bears-accessibility' ); ?></p></div>
			<?php endif; ?>

			<h2><?php esc_html_e( 'Connected AI providers', 'bears-accessibility' ); ?></h2>
			<?php if ( ! $catalog['providers'] ) : ?>
				<p>
					<?php esc_html_e( 'No configured AI provider was found. Add an API key under Settings → Connectors, then refresh the model list.', 'bears-accessibility' ); ?>
				</p>
			<?php else : ?>
				<ul>
					<?php foreach ( $catalog['providers'] as $provider ) : ?>
						<li>
							<strong><?php echo esc_html( $provider['name'] ); ?></strong> –
							<?php
							$vision_count = count( array_filter( array_column( $provider['models'], 'vision' ) ) );
							/* translators: 1: number of text models, 2: number of image-capable models */
							printf( esc_html__( '%1$d text models, %2$d of them accept images', 'bears-accessibility' ), count( $provider['models'] ), (int) $vision_count );
							?>
						</li>
					<?php endforeach; ?>
				</ul>
			<?php endif; ?>
			<?php foreach ( $catalog['errors'] as $provider_id => $error ) : ?>
				<div class="notice notice-error inline"><p><?php echo esc_html( $provider_id . ': ' . $error ); ?></p></div>
			<?php endforeach; ?>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="bears_ai_refresh_models">
				<?php wp_nonce_field( 'bears_ai_refresh_models' ); ?>
				<p>
					<button class="button"><?php esc_html_e( 'Refresh model list', 'bears-accessibility' ); ?></button>
					<span class="description">
						<?php
						/* translators: %s: time of last refresh */
						printf( esc_html__( 'Last fetched: %s', 'bears-accessibility' ), esc_html( wp_date( get_option( 'date_format' ) . ' ' . get_option( 'time_format' ), $catalog['fetched'] ) ) );
						?>
					</span>
				</p>
			</form>

			<form method="post" action="options.php">
				<?php settings_fields( self::GROUP ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><?php esc_html_e( 'AI assistance', 'bears-accessibility' ); ?></th>
						<td>
							<label>
								<input type="checkbox" name="<?php echo esc_attr( $name ); ?>[enabled]" value="1" <?php checked( $settings['enabled'] ); ?>>
								<?php esc_html_e( 'Use AI suggestions in the editor', 'bears-accessibility' ); ?>
							</label>
							<p class="description"><?php esc_html_e( 'When off, BEARS uses only its rule-based checks and sends no content to any AI service.', 'bears-accessibility' ); ?></p>
							<p>
								<label>
									<input type="checkbox" name="<?php echo esc_attr( $name ); ?>[auto_check_on_save]" value="1" <?php checked( $settings['auto_check_on_save'] ); ?>>
									<?php esc_html_e( 'Check the meaning automatically when a post is saved', 'bears-accessibility' ); ?>
								</label>
							</p>
							<p class="description"><?php esc_html_e( 'Otherwise editors start the meaning check with a button. Only changed content is sent again.', 'bears-accessibility' ); ?></p>
						</td>
					</tr>
					<tr>
						<th scope="row"><?php esc_html_e( 'Model selection', 'bears-accessibility' ); ?></th>
						<td>
							<fieldset>
								<label>
									<input type="radio" name="<?php echo esc_attr( $name ); ?>[mode]" value="auto" <?php checked( 'auto', $settings['mode'] ); ?>>
									<strong><?php esc_html_e( 'Automatic (recommended)', 'bears-accessibility' ); ?></strong>
								</label>
								<p class="description"><?php esc_html_e( 'Uses the same models as the Media Library “Generate Alt Text” button (WordPress AI plugin), then the WordPress default. Retired models are replaced automatically.', 'bears-accessibility' ); ?></p>
								<br>
								<label>
									<input type="radio" name="<?php echo esc_attr( $name ); ?>[mode]" value="custom" <?php checked( 'custom', $settings['mode'] ); ?>>
									<strong><?php esc_html_e( 'Custom order', 'bears-accessibility' ); ?></strong>
								</label>
								<p class="description"><?php esc_html_e( 'Choose a preferred model and fallbacks per task. BEARS tries them in this order when a model is overloaded, times out or has been retired.', 'bears-accessibility' ); ?></p>
							</fieldset>
						</td>
					</tr>
				</table>

				<div id="bears-auto" <?php echo 'auto' === $settings['mode'] ? '' : 'hidden'; ?>>
					<h2><?php esc_html_e( 'Automatic selection', 'bears-accessibility' ); ?></h2>
					<?php foreach ( array( 'vision' => __( 'Image descriptions (alt text)', 'bears-accessibility' ), 'text' => __( 'Text checks (links, headings, language, tables)', 'bears-accessibility' ) ) as $capability => $label ) : ?>
						<h3><?php echo esc_html( $label ); ?></h3>
						<ol class="bears-auto-list">
							<?php $first = true; ?>
							<?php foreach ( Service::model_attempts( 'vision' === $capability, array_merge( $settings, array( 'mode' => 'auto' ) ) ) as $attempt ) : ?>
								<?php $html = $attempt ? self::attempt_html( $attempt, $catalog, $first ) : esc_html__( 'WordPress default selection (any connected model that fits)', 'bears-accessibility' ); ?>
								<?php $first = $first && '' === $html; ?>
								<?php if ( '' !== $html ) : ?>
									<li><?php echo $html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped in attempt_html(). ?></li>
								<?php endif; ?>
							<?php endforeach; ?>
						</ol>
						<button type="button" class="button bears-test" data-capability="<?php echo esc_attr( $capability ); ?>" data-model=""><?php esc_html_e( 'Test', 'bears-accessibility' ); ?></button>
						<span class="bears-test-result"></span>
					<?php endforeach; ?>
				</div>

				<div id="bears-custom" <?php echo 'custom' === $settings['mode'] ? '' : 'hidden'; ?>>
					<?php
					$this->render_model_table( 'vision_models', true, __( 'Image descriptions (alt text) – needs a model that accepts images', 'bears-accessibility' ), $settings, $catalog );
					$this->render_model_table(
						'text_models',
						false,
						__( 'Text checks (links, headings, language, tables) – a mid-range model is recommended', 'bears-accessibility' ),
						$settings,
						$catalog,
						__( 'The smallest models (often named “mini”, “nano” or “lite”) are cheaper, but they often cannot reword a link without repeating the sentence, especially in languages with many word endings, such as Hungarian. BEARS then rejects their suggestions, and you have to write the text yourself. Add a small model as a fallback, not as the preferred model.', 'bears-accessibility' )
					);
					?>
					<p>
						<label>
							<input type="checkbox" name="<?php echo esc_attr( $name ); ?>[fallback_to_auto]" value="1" <?php checked( $settings['fallback_to_auto'] ); ?>>
							<?php esc_html_e( 'If all chosen models fail, fall back to automatic selection', 'bears-accessibility' ); ?>
						</label>
					</p>
				</div>

				<h2><?php esc_html_e( 'Advanced', 'bears-accessibility' ); ?></h2>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><?php esc_html_e( 'Language check', 'bears-accessibility' ); ?></th>
						<td>
							<label>
								<input type="checkbox" name="<?php echo esc_attr( $name ); ?>[thorough_language]" value="1" <?php checked( $settings['thorough_language'] ); ?>>
								<?php esc_html_e( 'Thorough: send every paragraph to the AI, not only those the local detector flags', 'bears-accessibility' ); ?>
							</label>
							<p class="description"><?php esc_html_e( 'Finds more short foreign phrases, but uses more AI requests. Useful for evaluation.', 'bears-accessibility' ); ?></p>
						</td>
					</tr>
					<tr>
						<th scope="row"><label for="bears-timeout-vision"><?php esc_html_e( 'Timeout for images (s)', 'bears-accessibility' ); ?></label></th>
						<td><input id="bears-timeout-vision" type="number" min="10" max="180" name="<?php echo esc_attr( $name ); ?>[timeout_vision]" value="<?php echo esc_attr( $settings['timeout_vision'] ); ?>" class="small-text"></td>
					</tr>
					<tr>
						<th scope="row"><label for="bears-timeout-text"><?php esc_html_e( 'Timeout for text (s)', 'bears-accessibility' ); ?></label></th>
						<td><input id="bears-timeout-text" type="number" min="10" max="180" name="<?php echo esc_attr( $name ); ?>[timeout_text]" value="<?php echo esc_attr( $settings['timeout_text'] ); ?>" class="small-text"></td>
					</tr>
				</table>
				<?php submit_button(); ?>
			</form>

			<?php if ( is_array( $learned ) && $learned ) : ?>
				<h2><?php esc_html_e( 'Last working models', 'bears-accessibility' ); ?></h2>
				<p class="description"><?php esc_html_e( 'BEARS remembers the model that last answered and tries it first next time. Forget it if you change providers or models.', 'bears-accessibility' ); ?></p>
				<ul>
					<?php foreach ( $learned as $capability => $model ) : ?>
						<li><code><?php echo esc_html( $capability ); ?></code>: <?php echo esc_html( self::label( $model ) ); ?></li>
					<?php endforeach; ?>
				</ul>
				<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
					<input type="hidden" name="action" value="bears_ai_forget_learned">
					<?php wp_nonce_field( 'bears_ai_forget_learned' ); ?>
					<button class="button"><?php esc_html_e( 'Forget', 'bears-accessibility' ); ?></button>
				</form>
			<?php endif; ?>
		</div>
		<?php
	}

	private function render_model_table( string $key, bool $vision, string $title, array $settings, array $catalog, string $help = '' ): void {
		$selected = array_values( (array) $settings[ $key ] );
		$labels   = array(
			__( 'Preferred', 'bears-accessibility' ),
			__( 'Fallback 1', 'bears-accessibility' ),
			__( 'Fallback 2', 'bears-accessibility' ),
		);
		?>
		<h2><?php echo esc_html( $title ); ?></h2>
		<?php if ( '' !== $help ) : ?>
			<p class="description" style="max-width:900px"><?php echo esc_html( $help ); ?></p>
		<?php endif; ?>
		<table class="widefat striped bears-models" style="max-width:900px">
			<tbody>
				<?php for ( $i = 0; $i < self::SLOTS; $i++ ) : ?>
					<?php $current = $selected[ $i ] ?? ''; ?>
					<tr>
						<th scope="row" style="width:120px"><label for="<?php echo esc_attr( "bears-{$key}-{$i}" ); ?>"><?php echo esc_html( $labels[ $i ] ); ?></label></th>
						<td>
							<select id="<?php echo esc_attr( "bears-{$key}-{$i}" ); ?>" name="<?php echo esc_attr( Service::OPTION . "[{$key}][]" ); ?>" class="bears-model-select">
								<option value=""><?php esc_html_e( '— none —', 'bears-accessibility' ); ?></option>
								<?php foreach ( $catalog['providers'] as $provider ) : ?>
									<optgroup label="<?php echo esc_attr( $provider['name'] ); ?>">
										<?php foreach ( $provider['models'] as $model ) : ?>
											<?php
											if ( $vision && ! $model['vision'] ) {
												continue;
											}
											$value = $provider['id'] . '::' . $model['id'];
											?>
											<option value="<?php echo esc_attr( $value ); ?>" <?php selected( $current, $value ); ?>>
												<?php echo esc_html( $model['name'] && $model['name'] !== $model['id'] ? "{$model['name']} ({$model['id']})" : $model['id'] ); ?>
											</option>
										<?php endforeach; ?>
									</optgroup>
								<?php endforeach; ?>
								<?php if ( $current && ! in_array( $current, Model_Catalog::keys( $vision ), true ) ) : ?>
									<option value="<?php echo esc_attr( $current ); ?>" selected><?php echo esc_html( $current . ' – ' . __( 'not available any more', 'bears-accessibility' ) ); ?></option>
								<?php endif; ?>
							</select>
						</td>
						<td style="width:40%">
							<button type="button" class="button bears-test" data-capability="<?php echo esc_attr( $vision ? 'vision' : 'text' ); ?>" data-select="<?php echo esc_attr( "bears-{$key}-{$i}" ); ?>"><?php esc_html_e( 'Test', 'bears-accessibility' ); ?></button>
							<span class="bears-test-result"></span>
						</td>
					</tr>
				<?php endfor; ?>
			</tbody>
		</table>
		<?php
	}

	private static function inline_js(): string {
		$path    = '/' . Rest_Controller::NAMESPACE_V1 . '/settings/test';
		$strings = wp_json_encode(
			array(
				'testing' => __( 'Testing…', 'bears-accessibility' ),
				'choose'  => __( 'Choose a model first.', 'bears-accessibility' ),
				'ok'      => __( 'works', 'bears-accessibility' ),
				'failed'  => __( 'failed', 'bears-accessibility' ),
			)
		);
		return <<<JS
document.addEventListener( 'DOMContentLoaded', function () {
	var t = {$strings};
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
			wp.apiFetch( { path: '{$path}', method: 'POST', data: { capability: button.dataset.capability, model: model } } )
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
JS;
	}
}
