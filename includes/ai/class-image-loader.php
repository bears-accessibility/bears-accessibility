<?php
/**
 * Loads an image for a vision request as a data URI.
 *
 * Sends the "large" intermediate size (≈1024 px) instead of the original
 * upload: much smaller payload -> lower latency and fewer timeouts, and the
 * model does not need more pixels to describe an image.
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI;

use WP_Error;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Image_Loader {

	const MAX_BYTES = 8 * MB_IN_BYTES;
	const MIME      = array( 'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif' );

	/**
	 * @return array{data_uri:string, attachment_id:int}|WP_Error
	 */
	public static function load( int $attachment_id, string $url ) {
		$url = self::absolute_url( $url );
		if ( ! $attachment_id && $url ) {
			$attachment_id = (int) attachment_url_to_postid( self::strip_size_suffix( $url ) );
		}

		if ( $attachment_id && wp_attachment_is_image( $attachment_id ) ) {
			$path = self::best_local_path( $attachment_id );
			if ( $path ) {
				$uri = self::file_to_data_uri( $path );
				if ( ! is_wp_error( $uri ) ) {
					return array( 'data_uri' => $uri, 'attachment_id' => $attachment_id );
				}
			}
		}

		if ( $url && wp_http_validate_url( $url ) ) {
			// wp_safe_remote_get() refuses private/internal addresses (SSRF).
			$response = wp_safe_remote_get(
				$url,
				array(
					'timeout'             => 15,
					'redirection'         => 2,
					'limit_response_size' => self::MAX_BYTES,
				)
			);
			if ( ! is_wp_error( $response ) && 200 === (int) wp_remote_retrieve_response_code( $response ) ) {
				$mime = strtolower( trim( explode( ';', (string) wp_remote_retrieve_header( $response, 'content-type' ) )[0] ) );
				$body = wp_remote_retrieve_body( $response );
				if ( in_array( $mime, self::MIME, true ) && '' !== $body ) {
					return array(
						'data_uri'      => 'data:' . $mime . ';base64,' . base64_encode( $body ), // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
						'attachment_id' => 0,
					);
				}
			}
		}

		return new WP_Error( 'bears_image_unreadable', __( 'The image could not be read (unsupported type, e.g. SVG, or not reachable).', 'bears-accessibility' ), array( 'status' => 422 ) );
	}

	/** Attachment metadata useful as context (title, caption, description, file name). */
	public static function attachment_meta( int $attachment_id ): array {
		if ( ! $attachment_id ) {
			return array();
		}
		$post = get_post( $attachment_id );
		if ( ! $post ) {
			return array();
		}
		return array_filter(
			array(
				'title'       => wp_strip_all_tags( $post->post_title ),
				'caption'     => wp_strip_all_tags( $post->post_excerpt ),
				'description' => mb_substr( wp_strip_all_tags( $post->post_content ), 0, 500 ),
				'library_alt' => (string) get_post_meta( $attachment_id, '_wp_attachment_image_alt', true ),
				'file_name'   => wp_basename( (string) get_attached_file( $attachment_id ) ),
			)
		);
	}

	private static function best_local_path( int $attachment_id ): string {
		$original = (string) get_attached_file( $attachment_id );
		$large    = image_get_intermediate_size( $attachment_id, 'large' );
		if ( is_array( $large ) && ! empty( $large['path'] ) ) {
			$uploads = wp_get_upload_dir();
			$path    = trailingslashit( $uploads['basedir'] ) . $large['path'];
			if ( file_exists( $path ) ) {
				return $path;
			}
		}
		return file_exists( $original ) ? $original : '';
	}

	/** @return string|WP_Error */
	private static function file_to_data_uri( string $path ) {
		$type = wp_check_filetype( $path );
		$mime = $type['type'] ?? '';
		if ( ! in_array( $mime, self::MIME, true ) || filesize( $path ) > self::MAX_BYTES ) {
			return new WP_Error( 'bears_image_type' );
		}
		$data = file_get_contents( $path ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents
		return false === $data ? new WP_Error( 'bears_image_read' ) : 'data:' . $mime . ';base64,' . base64_encode( $data ); // phpcs:ignore WordPress.PHP.DiscouragedPHPFunctions.obfuscation_base64_encode
	}

	/** Addresses written by hand in HTML often leave out the site: "/wp-content/…". */
	private static function absolute_url( string $url ): string {
		if ( '' === $url || '/' !== $url[0] ) {
			return $url;
		}
		$home = wp_parse_url( home_url() );
		if ( 0 === strpos( $url, '//' ) ) {
			return $home['scheme'] . ':' . $url;
		}
		$port = isset( $home['port'] ) ? ':' . $home['port'] : '';
		return $home['scheme'] . '://' . $home['host'] . $port . $url;
	}

	private static function strip_size_suffix( string $url ): string {
		return (string) preg_replace( '/-\d+x\d+(?=\.[a-z0-9]+(?:\?.*)?$)/i', '', $url );
	}
}
