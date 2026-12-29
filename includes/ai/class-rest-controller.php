<?php
/**
 * REST endpoints used by the editor:
 *   POST /bears-accessibility/v1/ai/{task}
 *
 * Tasks: alt-text, alt-shorten, table-caption, header-cells, page-title,
 *        section-headings, abbreviation, sensory-rewrite, simplify, short-name (on demand, one item)
 *        transcript, captions, pdf-content (on demand, files)
 *        audit-links, audit-headings, audit-language, audit-tables, audit-alts (batch)
 *
 * @package Bears\Accessibility
 */

namespace Bears\Accessibility\AI;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Rest_Controller {

	const NAMESPACE_V1 = 'bears-accessibility/v1';

	/** @var array<string, Task> */
	private $tasks = array();

	public function __construct() {
		$tasks = array(
			new Tasks\Alt_Text_Task(),
			new Tasks\Alt_Shorten_Task(),
			new Tasks\Table_Caption_Task(),
			new Tasks\Link_Audit_Task(),
			new Tasks\Heading_Audit_Task(),
			new Tasks\Language_Audit_Task(),
			new Tasks\Table_Audit_Task(),
			new Tasks\Header_Cells_Task(),
			new Tasks\Page_Title_Task(),
			new Tasks\Section_Headings_Task(),
			new Tasks\Abbreviation_Task(),
			new Tasks\Sensory_Rewrite_Task(),
			new Tasks\Simplify_Task(),
			new Tasks\Plain_Summary_Task(),
			new Tasks\Transcript_Task(),
			new Tasks\Short_Name_Task(),
			new Tasks\Alt_Audit_Task(),
			new Tasks\Pdf_Content_Task(),
			new Tasks\Captions_Task(),
		);

		/**
		 * Filters the AI tasks BEARS exposes (add your own Task subclasses here).
		 *
		 * @param Task[] $tasks Task instances.
		 */
		foreach ( (array) apply_filters( 'bears_accessibility_ai_tasks', $tasks ) as $task ) {
			if ( $task instanceof Task ) {
				$this->tasks[ $task->id() ] = $task;
			}
		}
	}

	public function register_routes(): void {
		register_rest_route(
			self::NAMESPACE_V1,
			'/ai/(?P<task>[a-z0-9-]+)',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'handle' ),
				'permission_callback' => array( $this, 'can_use' ),
				'args'                => array(
					'post_id' => array(
						'type'              => 'integer',
						'required'          => false,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);

		// Last meaning-check results of a post, so a reload does not need the AI again.
		register_rest_route(
			self::NAMESPACE_V1,
			'/audit-cache/(?P<id>\d+)',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'save_audit_cache' ),
				'permission_callback' => static function ( WP_REST_Request $request ) {
					return current_user_can( 'edit_post', (int) $request['id'] );
				},
			)
		);

		// Marks of the post or template open in the site editor.
		register_rest_route(
			self::NAMESPACE_V1,
			'/entity-marks',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( $this, 'get_entity_marks' ),
					'permission_callback' => array( $this, 'can_use_entity' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( $this, 'save_entity_marks' ),
					'permission_callback' => array( $this, 'can_use_entity' ),
				),
			)
		);

		// "Not a problem" marks of rule-based checks (decisions, saved at once).
		register_rest_route(
			self::NAMESPACE_V1,
			'/reviewed/(?P<id>\d+)',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'save_reviewed' ),
				'permission_callback' => static function ( WP_REST_Request $request ) {
					return current_user_can( 'edit_post', (int) $request['id'] );
				},
			)
		);

		// "Fix later" marks of a post (rule-based checks too, so not tied to AI).
		register_rest_route(
			self::NAMESPACE_V1,
			'/postponed/(?P<id>\d+)',
			array(
				'methods'             => 'POST',
				'callback'            => array( $this, 'save_postponed' ),
				'permission_callback' => static function ( WP_REST_Request $request ) {
					return current_user_can( 'edit_post', (int) $request['id'] );
				},
			)
		);
	}

	/** Option with the marks of site editor entities that are not posts ("theme//header"). */
	const TEMPLATE_MARKS_OPTION = 'bears_accessibility_template_marks';

	/** Option with the stored page check results of templates and template parts. */
	const TEMPLATE_AUDITS_OPTION = 'bears_accessibility_template_audits';

	/** Numeric IDs are posts; anything else is a theme template or template part. */
	public function can_use_entity( WP_REST_Request $request ) {
		$entity = (string) $request['entity'];
		if ( ctype_digit( $entity ) ) {
			return current_user_can( 'edit_post', (int) $entity );
		}
		return current_user_can( 'edit_theme_options' );
	}

	/** Marks of what the site editor has open: it switches entities without a page load. */
	public function get_entity_marks( WP_REST_Request $request ) {
		$entity = (string) $request['entity'];
		if ( ctype_digit( $entity ) ) {
			$id    = (int) $entity;
			$audit = self::audit_cache( $id );
			$marks = array(
				'reviewed'  => self::reviewed( $id ),
				'postponed' => self::postponed( $id ),
				'dismissed' => $audit['dismissed'] ?? array(),
				'audit'     => $audit,
			);
		} else {
			$all    = (array) get_option( self::TEMPLATE_MARKS_OPTION, array() );
			$marks  = (array) ( $all[ $entity ] ?? array() );
			$audits = (array) get_option( self::TEMPLATE_AUDITS_OPTION, array() );

			$marks['audit'] = $audits[ $entity ] ?? null;
		}
		return new WP_REST_Response( (object) $marks, 200 );
	}

	/** Saves whichever of the three lists is sent. */
	public function save_entity_marks( WP_REST_Request $request ) {
		$entity = (string) $request['entity'];
		$data   = (array) $request->get_json_params();
		$limits = array(
			'reviewed'  => 500,
			'postponed' => 300,
			'dismissed' => 500,
		);
		$lists  = array();
		foreach ( $limits as $kind => $limit ) {
			if ( isset( $data[ $kind ] ) && is_array( $data[ $kind ] ) ) {
				$lists[ $kind ] = self::clean_marks( $data[ $kind ], $limit );
			}
		}

		if ( ctype_digit( $entity ) ) {
			$id = (int) $entity;
			if ( ! get_post( $id ) ) {
				return new WP_Error( 'bears_bad_entity', 'Invalid post', array( 'status' => 400 ) );
			}
			if ( isset( $lists['reviewed'] ) ) {
				self::store_marks( $id, self::REVIEWED_META, $lists['reviewed'] );
			}
			if ( isset( $lists['postponed'] ) ) {
				self::store_marks( $id, self::POSTPONED_META, $lists['postponed'] );
			}
			if ( isset( $lists['dismissed'] ) ) {
				$audit              = self::audit_cache( $id ) ?? array(
					'v'      => self::AUDIT_FORMAT,
					'audits' => array(),
				);
				$audit['dismissed'] = $lists['dismissed'];
				update_post_meta( $id, self::AUDIT_META, wp_slash( wp_json_encode( $audit ) ) );
			}
		} else {
			if ( strlen( $entity ) > 200 ) {
				return new WP_Error( 'bears_bad_entity', 'Invalid template', array( 'status' => 400 ) );
			}
			$all            = (array) get_option( self::TEMPLATE_MARKS_OPTION, array() );
			$all[ $entity ] = array_filter( array_merge( (array) ( $all[ $entity ] ?? array() ), $lists ) );
			update_option( self::TEMPLATE_MARKS_OPTION, array_filter( $all ), false );

			if ( isset( $data['audit'] ) && is_array( $data['audit'] ) ) {
				$snapshot = self::audit_snapshot( $data['audit'] );
				if ( is_wp_error( $snapshot ) ) {
					return $snapshot;
				}
				// Dismissals of a template live in the marks option above.
				$snapshot['dismissed'] = array();
				$audits                = (array) get_option( self::TEMPLATE_AUDITS_OPTION, array() );
				$audits[ $entity ]     = $snapshot;
				update_option( self::TEMPLATE_AUDITS_OPTION, $audits, false );
			}
		}
		return new WP_REST_Response( array( 'saved' => true ), 200 );
	}

	private static function clean_marks( array $list, int $limit ): array {
		$marks = array();
		foreach ( $list as $mark ) {
			if ( is_string( $mark ) && '' !== $mark ) {
				$marks[] = mb_substr( sanitize_text_field( $mark ), 0, 200 );
			}
		}
		return array_slice( array_values( array_unique( $marks ) ), -$limit );
	}

	private static function store_marks( int $post_id, string $meta_key, array $marks ) {
		if ( $marks ) {
			update_post_meta( $post_id, $meta_key, wp_slash( wp_json_encode( $marks ) ) );
		} else {
			delete_post_meta( $post_id, $meta_key );
		}
	}

	/** Post meta key of the "Fix later" marks (rule + block content fingerprint). */
	const POSTPONED_META = '_bears_postponed';

	/** Post meta key of the "This is not a problem here" marks of rule-based checks (since 1.3.1). */
	const REVIEWED_META = '_bears_reviewed';

	/** Stores the "Fix later" marks of a post (immediately; no revision, post not marked as changed). */
	public function save_postponed( WP_REST_Request $request ) {
		return self::save_marks( $request, self::POSTPONED_META, 300 );
	}

	/** Stores the "not a problem" marks of a post (immediately; they are decisions, not content). */
	public function save_reviewed( WP_REST_Request $request ) {
		return self::save_marks( $request, self::REVIEWED_META, 500 );
	}

	/** Shared: a list of short string marks in one post meta row. */
	private static function save_marks( WP_REST_Request $request, string $meta_key, int $limit ) {
		$post_id = (int) $request['id'];
		$data    = $request->get_json_params();
		if ( ! get_post( $post_id ) ) {
			return new WP_Error( 'bears_bad_postponed', 'Invalid post', array( 'status' => 400 ) );
		}
		$marks = self::clean_marks( (array) ( $data['marks'] ?? array() ), $limit );
		self::store_marks( $post_id, $meta_key, $marks );
		return new WP_REST_Response( array( 'saved' => count( $marks ) ), 200 );
	}

	/** "Not a problem" marks for the editor. */
	public static function reviewed( int $post_id ): array {
		return self::marks( $post_id, self::REVIEWED_META );
	}

	/** "Fix later" marks for the editor. */
	public static function postponed( int $post_id ): array {
		return self::marks( $post_id, self::POSTPONED_META );
	}

	private static function marks( int $post_id, string $meta_key ): array {
		if ( ! $post_id || ! current_user_can( 'edit_post', $post_id ) ) {
			return array();
		}
		$marks = json_decode( (string) get_post_meta( $post_id, $meta_key, true ), true );
		return is_array( $marks ) ? array_values( array_filter( $marks, 'is_string' ) ) : array();
	}

	/** Post meta key of the stored meaning-check results (not shown in custom fields: leading underscore). */
	const AUDIT_META = '_bears_ai_audit';

	/** Format version of the stored results; older formats are ignored on load. */
	const AUDIT_FORMAT = 1;

	/**
	 * Stores the snapshot sent by the editor. Plain post meta update: no revision,
	 * and the editor does not mark the post as changed.
	 *
	 * @return WP_REST_Response|WP_Error
	 */
	public function save_audit_cache( WP_REST_Request $request ) {
		$post_id = (int) $request['id'];
		$data    = $request->get_json_params();
		if ( ! is_array( $data ) || ! get_post( $post_id ) ) {
			return new WP_Error( 'bears_bad_audit_cache', 'Invalid data', array( 'status' => 400 ) );
		}
		$snapshot = self::audit_snapshot( $data );
		if ( is_wp_error( $snapshot ) ) {
			return $snapshot;
		}
		update_post_meta( $post_id, self::AUDIT_META, wp_slash( wp_json_encode( $snapshot ) ) );
		return new WP_REST_Response( array( 'saved' => true ), 200 );
	}

	/** @return array|WP_Error The snapshot in its stored form. */
	private static function audit_snapshot( array $data ) {
		$snapshot = array(
			'v'         => self::AUDIT_FORMAT,
			'savedAt'   => time(),
			// Admin language the "reason" texts were written in.
			'ui'        => sanitize_text_field( (string) ( $data['ui'] ?? '' ) ),
			'audits'    => is_array( $data['audits'] ?? null ) ? $data['audits'] : array(),
			'dismissed' => array_slice( array_values( array_filter( (array) ( $data['dismissed'] ?? array() ), 'is_string' ) ), 0, 500 ),
		);
		$json = wp_json_encode( $snapshot );
		if ( ! $json || strlen( $json ) > 300000 ) {
			return new WP_Error( 'bears_audit_cache_too_large', 'Too large', array( 'status' => 413 ) );
		}
		return $snapshot;
	}

	/** Stored snapshot for the editor, or null. */
	public static function audit_cache( int $post_id ): ?array {
		if ( ! $post_id || ! current_user_can( 'edit_post', $post_id ) ) {
			return null;
		}
		$data = json_decode( (string) get_post_meta( $post_id, self::AUDIT_META, true ), true );
		return is_array( $data ) && self::AUDIT_FORMAT === ( $data['v'] ?? 0 ) ? $data : null;
	}

	public function can_use( WP_REST_Request $request ) {
		$post_id = (int) $request->get_param( 'post_id' );
		if ( $post_id ) {
			return current_user_can( 'edit_post', $post_id );
		}
		return current_user_can( 'edit_posts' );
	}

	/**
	 * @return WP_REST_Response|WP_Error
	 */
	public function handle( WP_REST_Request $request ) {
		$slug = (string) $request['task'];
		if ( ! isset( $this->tasks[ $slug ] ) ) {
			return new WP_Error( 'bears_unknown_task', 'Unknown task', array( 'status' => 404 ) );
		}

		$input = $request->get_json_params();
		$input = is_array( $input ) ? $input : array();

		$started = microtime( true );
		$result  = ( new Service() )->run( $this->tasks[ $slug ], $input );

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		$result['_ms'] = (int) round( ( microtime( true ) - $started ) * 1000 );
		return new WP_REST_Response( $result, 200 );
	}
}
