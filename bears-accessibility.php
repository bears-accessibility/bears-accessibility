<?php
/*
Plugin Name:       BEARS – Block Editor Accessibility Repair System
Description:       Finds accessibility problems while you edit in the block editor and fixes them with one click. Works fully without AI; AI suggestions are optional.
Author:            Kristóf Varga, Balázs Csontos
Author URI:        https://github.com/bears-accessibility
Tags:              accessibility, a11y, wcag, alt text, block editor
Requires at least: 6.6
Version:           1.8.3
License:           GPLv2 or later
License URI:       https://www.gnu.org/licenses/gpl-2.0.html
Text Domain:       bears-accessibility
*/

namespace Bears\Accessibility;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'BEARS_ACCESSIBILITY_DIR', plugin_dir_path( __FILE__ ) );
define( 'BEARS_ACCESSIBILITY_FILE', __FILE__ );

// AI layer (optional: only active on WordPress 7.0+ with a configured connector).
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/class-ai-service.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/class-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/class-image-loader.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/class-model-catalog.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-probe-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-alt-text-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-short-text-tasks.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-audit-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-link-audit-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-heading-audit-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-language-audit-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-table-audit-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-content-tasks.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-short-name-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-alt-audit-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-pdf-content-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/tasks/class-captions-task.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/ai/class-rest-controller.php';
require_once BEARS_ACCESSIBILITY_DIR . 'includes/admin/class-settings-page.php';

class Bears_Accessibility_Repair_System {
	public function __construct() {
		add_action( 'enqueue_block_editor_assets', array( $this, 'enqueue_assets' ) );
	}

	public static function load_textdomain() {
		// Bundled translations (languages/) are loaded first so that strings
		// added after the last wordpress.org language pack are translated too.
		$locale = determine_locale();
		$mofile = BEARS_ACCESSIBILITY_DIR . "languages/bears-accessibility-{$locale}.mo";
		if ( file_exists( $mofile ) ) {
			load_textdomain( 'bears-accessibility', $mofile, $locale );
		}
	}

	function enqueue_assets() {
		// The widgets screens have no page to check, and WordPress warns when
		// the post editor's scripts are loaded there.
		if ( isset( $GLOBALS['pagenow'] ) && in_array( $GLOBALS['pagenow'], array( 'widgets.php', 'customize.php' ), true ) ) {
			return;
		}
		$asset_file_path = plugin_dir_path( __FILE__ ) . 'build/index.asset.php';

		if ( file_exists( $asset_file_path ) ) {
			$asset_file   = include $asset_file_path;
			$dependencies = $asset_file['dependencies'];
			$version      = $asset_file['version'];
		} else {
			$dependencies = array( 'wp-api-fetch', 'wp-blocks', 'wp-components', 'wp-data', 'wp-editor', 'wp-element', 'wp-hooks', 'wp-i18n', 'wp-plugins', 'wp-rich-text' );
			$version      = '1.1.0';
		}

		wp_enqueue_script(
			'bears-accessibility-script',
			plugins_url( 'build/index.js', __FILE__ ),
			$dependencies,
			$version,
			true
		);

		wp_add_inline_script(
			'bears-accessibility-script',
			'window.bearsAccessibility = ' . wp_json_encode( self::editor_settings() ) . ';',
			'before'
		);

		wp_set_script_translations( 'bears-accessibility-script', 'bears-accessibility', BEARS_ACCESSIBILITY_DIR . 'languages' );

		wp_enqueue_style(
			'bears-accessibility-style',
			plugins_url( 'build/index.css', __FILE__ ),
			array(),
			$version
		);
	}

	/**
	 * Data the editor script needs. Content language != admin UI language:
	 * the alt text must follow the language of the CONTENT (site / post
	 * language), not the language of the person editing it.
	 */
	public static function editor_settings(): array {
		$post_id = isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		return array(
			'postId'             => $post_id,
			'auditCache'         => AI\Rest_Controller::audit_cache( $post_id ),
			'postponed'          => AI\Rest_Controller::postponed( $post_id ),
			'reviewed'           => AI\Rest_Controller::reviewed( $post_id ),
			'generalSettingsUrl' => current_user_can( 'manage_options' ) ? admin_url( 'options-general.php#WPLANG' ) : '',
			// Names in the site title (e.g. a brand in capitals) are not abbreviations to explain.
			'siteName'           => wp_specialchars_decode( get_bloginfo( 'name' ), ENT_QUOTES ),
			'lang'   => array(
				'site' => str_replace( '_', '-', self::site_locale() ),
				'post' => self::post_language( $post_id ),
				'ui'   => get_user_locale(),
			),
			'ai'     => array(
				'available'   => '' === AI\Service::unavailable_reason(),
				'reason'      => AI\Service::unavailable_reason(),
				'canManage'   => current_user_can( 'manage_options' ),
				'settingsUrl' => admin_url( 'options-general.php?page=bears-accessibility' ),
				'namespace'        => AI\Rest_Controller::NAMESPACE_V1,
				'thoroughLanguage' => ! empty( AI\Service::settings()['thorough_language'] ),
				'autoCheckOnSave'  => ! empty( AI\Service::settings()['auto_check_on_save'] ),
				// Can a connected model listen to audio? Null: not known yet (the
				// model list is not stored; the editor does not wait for it).
				'audio'            => self::audio_known(),
			),
		);
	}

	/** Per-post language from Polylang / WPML, or a custom filter. */
	/**
	 * The SITE language (Settings → General), independent of the current user.
	 *
	 * Neither get_bloginfo( 'language' ) nor get_locale() is reliable in wp-admin:
	 * both can return the user's profile language (determine_locale / locale
	 * switching). Content is published in the site language, so read the option.
	 */
	/** True/false when the stored model list says whether a model can listen to audio; null when unknown. */
	private static function audio_known() {
		if ( '' !== AI\Service::unavailable_reason() ) {
			return false;
		}
		$models = AI\Model_Catalog::audio_models( false );
		return null === $models ? null : (bool) $models;
	}

	public static function site_locale(): string {
		$locale = (string) get_option( 'WPLANG' );
		if ( '' === $locale && is_multisite() ) {
			$locale = (string) get_site_option( 'WPLANG' );
		}
		if ( '' === $locale && defined( 'WPLANG' ) && WPLANG ) {
			$locale = (string) WPLANG;
		}
		return '' !== $locale ? $locale : 'en_US';
	}

	public static function post_language( int $post_id ): string {
		$lang = '';
		if ( $post_id && function_exists( 'pll_get_post_language' ) ) {
			$lang = (string) pll_get_post_language( $post_id, 'locale' );
		} elseif ( $post_id && has_filter( 'wpml_post_language_details' ) ) {
			// WPML's own filter, not a BEARS hook.
			$details = apply_filters( 'wpml_post_language_details', null, $post_id ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound
			$lang    = is_array( $details ) ? (string) ( $details['locale'] ?? '' ) : '';
		}

		/**
		 * Filters the content language of a post (BCP 47 or locale, e.g. "hu-HU" / "hu_HU").
		 *
		 * @param string $lang    Detected language or ''.
		 * @param int    $post_id Post ID.
		 */
		return str_replace( '_', '-', (string) apply_filters( 'bears_accessibility_post_language', $lang, $post_id ) );
	}
}

// Prefer the bundled editor translations over an older language pack.
add_filter(
	'load_script_translation_file',
	static function ( $file, $handle, $domain ) {
		if ( 'bears-accessibility' !== $domain ) {
			return $file;
		}
		$bundled = BEARS_ACCESSIBILITY_DIR . 'languages/bears-accessibility-' . determine_locale() . '-' . md5( 'build/index.js' ) . '.json';
		return file_exists( $bundled ) ? $bundled : $file;
	},
	10,
	3
);

add_action(
	'rest_api_init',
	static function () {
		( new AI\Rest_Controller() )->register_routes();
	}
);

// A provider plugin switched on or off changes the available models: list them again.
add_action( 'activated_plugin', array( AI\Model_Catalog::class, 'flush' ) );
add_action( 'deactivated_plugin', array( AI\Model_Catalog::class, 'flush' ) );

// Translations: editor, settings page and REST (AI error messages).
add_action( 'init', array( Bears_Accessibility_Repair_System::class, 'load_textdomain' ) );

// Settings → BEARS (also registers its REST test route, so not admin-only).
new Admin\Settings_Page();

if ( is_admin() ) {
	new Bears_Accessibility_Repair_System();
}
