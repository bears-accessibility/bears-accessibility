<?php
/**
 * Removes everything BEARS stored when the plugin is deleted
 * (Plugins → Delete). Deactivation keeps the data.
 *
 * @package Bears\Accessibility
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

/**
 * Deletes the BEARS data of the current site.
 */
function bears_accessibility_uninstall_site() {
	global $wpdb;

	// Settings and learned model data.
	delete_option( 'bears_accessibility_ai' );
	delete_option( 'bears_accessibility_ai_learned_models' );
	delete_option( 'bears_accessibility_no_temperature' );
	delete_option( 'bears_accessibility_template_marks' );
	delete_option( 'bears_accessibility_template_audits' );

	// Stored AI check results (one meta row per post).
	delete_post_meta_by_key( '_bears_ai_audit' );
	delete_post_meta_by_key( '_bears_postponed' );
	delete_post_meta_by_key( '_bears_reviewed' );

	// Transients: model list, AI response cache, provider cooldowns.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- one-off cleanup on uninstall.
	$wpdb->query(
		$wpdb->prepare(
			"DELETE FROM {$wpdb->options} WHERE option_name LIKE %s OR option_name LIKE %s OR option_name LIKE %s OR option_name LIKE %s",
			$wpdb->esc_like( '_transient_bears_ai_' ) . '%',
			$wpdb->esc_like( '_transient_timeout_bears_ai_' ) . '%',
			$wpdb->esc_like( '_transient_bears_accessibility_' ) . '%',
			$wpdb->esc_like( '_transient_timeout_bears_accessibility_' ) . '%'
		)
	);
}

if ( is_multisite() ) {
	foreach ( get_sites( array( 'fields' => 'ids', 'number' => 0 ) ) as $bears_site_id ) {
		switch_to_blog( $bears_site_id );
		bears_accessibility_uninstall_site();
		restore_current_blog();
	}
} else {
	bears_accessibility_uninstall_site();
}
