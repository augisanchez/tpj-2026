<?php
/**
 * Interviews with more than one interviewee, in the block editor.
 *
 * The 2015 theme kept each interviewee's name in interviewee_N_f /
 * interviewee_N_l post meta and marked each answer with
 * [int person='N' ...] (inc/shortcodes.php renders those). New posts do
 * the same without shortcodes:
 *   - the "Interviewees" sidebar panel (assets/article-panels.js) edits
 *     the same meta, so old posts show their names there too;
 *   - "Speaker 1" / "Speaker 2" paragraph styles mark who is talking.
 *
 * Output matches the shortcode, so the frontend styles both alike:
 *   <p class="int int-a int-pN"><span class="int-name">Name</span> ...
 * A name shows when the speaker changes or after a question, the full
 * name on that person's first turn and the first name after. Further
 * paragraphs of the same answer carry the class without a label.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const TPJ_INTERVIEW_SPEAKERS = [ 1, 2 ];

add_action( 'init', function () {
	$auth = function () {
		return current_user_can( 'edit_posts' );
	};
	foreach ( TPJ_INTERVIEW_SPEAKERS as $n ) {
		foreach ( [ 'f', 'l' ] as $part ) {
			register_post_meta( 'interview', "interviewee_{$n}_{$part}", [
				'type'              => 'string',
				'single'            => true,
				'show_in_rest'      => true,
				'sanitize_callback' => 'sanitize_text_field',
				'auth_callback'     => $auth,
			] );
		}
		register_block_style( 'core/paragraph', [
			'name'  => "speaker-{$n}",
			'label' => "Speaker {$n}",
		] );
	}
} );

// Each speaker paragraph gets the shortcode's classes and an empty label
// that tpj_fill_speaker_names() fills once the whole post has rendered.
add_filter( 'render_block', function ( $html, $block ) {
	if ( 'core/paragraph' !== ( $block['blockName'] ?? '' ) || '' === trim( $html ) ) {
		return $html;
	}
	$cls = (string) ( $block['attrs']['className'] ?? '' );
	if ( ! preg_match( '/\bis-style-speaker-(\d)\b/', $cls, $m ) ) {
		return $html;
	}
	$n = $m[1];
	return preg_replace_callback(
		'/<p\b([^>]*)>/',
		function ( $p ) use ( $n ) {
			$attrs = $p[1];
			$extra = "int int-a int-p{$n}";
			$attrs = false !== strpos( $attrs, 'class="' )
				? preg_replace( '/class="/', 'class="' . $extra . ' ', $attrs, 1 )
				: $attrs . ' class="' . $extra . '"';
			return '<p' . $attrs . '><span class="int-name" data-tpj-speaker="' . $n . '"></span>';
		},
		$html,
		1
	);
}, 10, 2 );

// After blocks (9) and shortcodes (11): walk the post in order, naming
// a speaker when they take over from someone else or after a question.
add_filter( 'the_content', 'tpj_fill_speaker_names', 20 );

function tpj_fill_speaker_names( $content ) {
	if ( false === strpos( $content, 'data-tpj-speaker=' ) ) {
		return $content;
	}
	$post_id = get_the_ID();
	$names   = [];
	foreach ( TPJ_INTERVIEW_SPEAKERS as $n ) {
		$names[ $n ] = [
			trim( (string) get_post_meta( $post_id, "interviewee_{$n}_f", true ) ),
			trim( (string) get_post_meta( $post_id, "interviewee_{$n}_l", true ) ),
		];
	}
	$last = null;
	$seen = [];
	return preg_replace_callback(
		'/(<h[1-6]\b|class="[^"]*\bint-q\b)|<span class="int-name" data-tpj-speaker="(\d)"><\/span>/',
		function ( $m ) use ( $names, &$last, &$seen ) {
			if ( '' !== $m[1] ) {
				$last = null; // a question: the next answer is named again
				return $m[0];
			}
			$n = (int) $m[2];
			if ( $n === $last ) {
				return '';
			}
			$last  = $n;
			$given = $names[ $n ][0] ?? '';
			$name  = empty( $seen[ $n ] ) ? trim( $given . ' ' . ( $names[ $n ][1] ?? '' ) ) : $given;
			$seen[ $n ] = true;
			return '' === $name ? '' : '<span class="int-name">' . esc_html( $name ) . '</span> ';
		},
		$content
	);
}
