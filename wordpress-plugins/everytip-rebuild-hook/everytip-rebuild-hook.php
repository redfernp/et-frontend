<?php
/**
 * Plugin Name: EveryTip Rebuild Hook
 * Description: Rebuilds the Astro front end on GitHub when published content, menus or Ninja Tables rows change.
 * Version: 1.2.0
 * Requires PHP: 7.4
 *
 * Content change -> GitHub rebuild of the Astro front end.
 * Token: define( 'EVERYTIP_PREVIEW_DISPATCH_TOKEN', '...' ); in wp-config.php.
 *
 * Three triggers, all debounced into one dispatch about a minute after the last change:
 *  - saving a published post, page or offer (or unpublishing one);
 *  - saving or deleting a menu (Appearance > Menus, or the Customizer);
 *  - Ninja Tables row edits, which never touch the article itself. A two-minute cron compares
 *    the tables' latest updated_at and row count with the last value it saw.
 */
defined( 'ABSPATH' ) || exit;
// An older content-model plugin may ship the first version of this hook. Its functions are kept
// (never declared twice) and the rest of this file, including the admin-bar button, still loads.
if ( ! function_exists( 'everytip_rebuild_enabled' ) ) :
function everytip_rebuild_enabled() {
	return defined( 'EVERYTIP_PREVIEW_DISPATCH_TOKEN' ) && EVERYTIP_PREVIEW_DISPATCH_TOKEN;
}
endif;

if ( ! function_exists( 'everytip_queue_frontend_rebuild' ) ) :
function everytip_queue_frontend_rebuild() {
	if ( everytip_rebuild_enabled() && ! wp_next_scheduled( 'everytip_dispatch_preview_build' ) ) {
		wp_schedule_single_event( time() + 60, 'everytip_dispatch_preview_build' );
	}
}
endif;

// Only changes the public site can show: published now, or published before this save.
if ( ! function_exists( 'everytip_rebuild_on_status' ) ) :
function everytip_rebuild_on_status( $new_status, $old_status, $post ) {
	if ( wp_is_post_revision( $post ) || wp_is_post_autosave( $post ) ||
		! in_array( $post->post_type, array( 'post', 'page', 'et_offer', 'ninja-table' ), true ) ) {
		return;
	}
	if ( 'publish' === $new_status || 'publish' === $old_status ) {
		everytip_queue_frontend_rebuild();
	}
}
endif;
add_action( 'transition_post_status', 'everytip_rebuild_on_status', 100, 3 );

// Menus are not posts the check above covers, so they need their own hooks.
add_action( 'wp_update_nav_menu', 'everytip_queue_frontend_rebuild' );
add_action( 'wp_delete_nav_menu', 'everytip_queue_frontend_rebuild' );

// Ninja Tables row actions, where the installed version fires them.
foreach ( array( 'ninja_table_after_add_item', 'ninja_table_after_update_item', 'ninja_table_after_delete_items',
	'ninja_table_after_items_deleted', 'ninja_tables_after_table_import' ) as $everytip_hook ) {
	add_action( $everytip_hook, 'everytip_queue_frontend_rebuild' );
}

// Fallback for every other way rows change (imports, bulk edits, other plugins).
add_filter( 'cron_schedules', function ( $schedules ) {
	$schedules['everytip_two_minutes'] = array( 'interval' => 120, 'display' => 'Every two minutes (EveryTip)' );
	return $schedules;
} );
add_action( 'init', function () {
	if ( everytip_rebuild_enabled() && ! wp_next_scheduled( 'everytip_check_tip_tables' ) ) {
		wp_schedule_event( time() + 120, 'everytip_two_minutes', 'everytip_check_tip_tables' );
	}
} );
if ( ! function_exists( 'everytip_check_tip_tables' ) ) :
function everytip_check_tip_tables() {
	global $wpdb;
	$table = $wpdb->prefix . 'ninja_table_items';
	if ( $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) ) !== $table ) {
		return;
	}
	$row         = $wpdb->get_row( "SELECT MAX(updated_at) AS changed, COUNT(*) AS total FROM {$table}" );
	$fingerprint = $row ? $row->changed . '|' . $row->total : '';
	if ( get_option( 'everytip_tip_tables_fingerprint' ) !== $fingerprint ) {
		update_option( 'everytip_tip_tables_fingerprint', $fingerprint, false );
		everytip_queue_frontend_rebuild();
	}
}
endif;
add_action( 'everytip_check_tip_tables', 'everytip_check_tip_tables' );

if ( ! function_exists( 'everytip_dispatch_preview_build' ) ) :
function everytip_dispatch_preview_build() {
	if ( ! everytip_rebuild_enabled() ) {
		return;
	}
	$response = wp_remote_post( 'https://api.github.com/repos/redfernp/et-frontend/dispatches', array(
		'timeout' => 20,
		'redirection' => 0,
		'headers' => array( 'Authorization' => 'Bearer ' . EVERYTIP_PREVIEW_DISPATCH_TOKEN,
			'Accept' => 'application/vnd.github+json', 'Content-Type' => 'application/json', 'X-GitHub-Api-Version' => '2022-11-28' ),
		'body' => wp_json_encode( array( 'event_type' => 'everytip-content-saved' ) ),
	) );
	update_option( 'everytip_preview_last_dispatch', array( 'at' => gmdate( 'c' ),
		'status' => is_wp_error( $response ) ? 'transport_error' : wp_remote_retrieve_response_code( $response ) ), false );
}
endif;
add_action( 'everytip_dispatch_preview_build', 'everytip_dispatch_preview_build' );

// "Rebuild site now" in the admin bar for editors: dispatches straight away (no one-minute wait),
// for when the newsletter needs today's tips live. The hover title shows the last dispatch.
add_action( 'admin_bar_menu', function ( $bar ) {
	if ( ! current_user_can( 'edit_posts' ) ) {
		return;
	}
	$last = get_option( 'everytip_preview_last_dispatch' );
	$bar->add_node( array(
		'id'    => 'everytip-rebuild',
		'title' => everytip_rebuild_enabled() ? 'Rebuild site now' : 'Rebuild site now (token missing)',
		'href'  => wp_nonce_url( admin_url( 'admin-post.php?action=everytip_rebuild_now' ), 'everytip_rebuild_now' ),
		'meta'  => array( 'title' => $last ? sprintf( 'Last rebuild request: %s (HTTP %s). The site updates about 3 to 5 minutes after a request.', $last['at'], $last['status'] ) : 'The site updates about 3 to 5 minutes after a request.' ),
	) );
}, 100 );

add_action( 'admin_post_everytip_rebuild_now', function () {
	if ( ! current_user_can( 'edit_posts' ) || ! check_admin_referer( 'everytip_rebuild_now' ) ) {
		wp_die( 'Not allowed.' );
	}
	wp_clear_scheduled_hook( 'everytip_dispatch_preview_build' );
	everytip_dispatch_preview_build();
	$last = get_option( 'everytip_preview_last_dispatch' );
	$ok   = is_array( $last ) && in_array( (int) $last['status'], array( 200, 204 ), true );
	wp_safe_redirect( add_query_arg( 'everytip_rebuild', $ok ? 'sent' : 'failed', wp_get_referer() ?: admin_url() ) );
	exit;
} );

add_action( 'admin_notices', function () {
	if ( empty( $_GET['everytip_rebuild'] ) ) {
		return;
	}
	$sent = 'sent' === $_GET['everytip_rebuild'];
	printf( '<div class="notice notice-%s is-dismissible"><p>%s</p></div>', $sent ? 'success' : 'error',
		$sent ? 'Rebuild requested. The site will show the changes in about 3 to 5 minutes.' : ( everytip_rebuild_enabled() ? 'The rebuild request failed. Try again, or tell Paul.' : 'The rebuild token is missing from wp-config.php (EVERYTIP_PREVIEW_DISPATCH_TOKEN), so nothing was sent.' ) );
} );
