<?php
/*
Plugin Name:       BEARS – Block Editor Accessibility Repair System
Description:       A semi-automated, user-approved accessibility repair system for the Gutenberg block editor.
Author:            Kristóf Varga, Balázs Csontos
Author URI:        https://dcs.uni-pannon.hu/
Tags:              gutenberg, accessibility, repair, tool, a11y
Requires at least: 6.6
Tested up to:      7.0
Version:           1.0.2
License:           GPLv2 or later
License URI:       https://www.gnu.org/licenses/gpl-2.0.html
Text Domain:       bears-accessibility
*/

namespace Bears\Accessibility;

if ( ! defined( 'ABSPATH' ) ) {
	exit; 
}

class Bears_Accessibility_Repair_System {
    public function __construct() {
        add_action( 'enqueue_block_editor_assets', [$this, 'enqueue_assets'] );
        add_action( 'init', [$this, 'load_textdomain'] );
    }

    function load_textdomain() {
        load_plugin_textdomain( 'bears-accessibility' );
    }

    function enqueue_assets() {
        $asset_file_path = plugin_dir_path( __FILE__ ).'build/index.asset.php';

        if( file_exists( $asset_file_path ) ) {
            $asset_file   = include $asset_file_path;
            $dependencies = $asset_file['dependencies'];
            $version      = $asset_file['version'];
        } else {
            $dependencies = [ 'wp-blocks', 'wp-components', 'wp-data', 'wp-editor', 'wp-element', 'wp-i18n', 'wp-plugins' ];
            $version      = '1.0.0';
        }

        wp_enqueue_script(
            'bears-accessibility-script',
            plugins_url( 'build/index.js', __FILE__ ), $dependencies,
            $version,
            true
        );

        wp_set_script_translations( 'bears-accessibility-script', 'bears-accessibility' );

        wp_enqueue_style(
            'bears-accessibility-style',
            plugins_url( 'build/index.css', __FILE__ ),
            [],
            $version );
    }
}

if( is_admin() ) {
    new Bears_Accessibility_Repair_System();
}