/**
 * Editor experience for essays / interviews / features. Plain JS on
 * wp.* globals (no build step), matching article-panels.js.
 *
 *  - Cover image help text (the Featured image panel, relabelled).
 *  - Themes and Genres panels show each term's definition under it.
 *  - "Tag suggestions" panel: runs the archive tagger on this draft.
 *  - Pre-publish checks: genre, photographer credit, cover image.
 *
 * Server side: inc/editor-experience.php.
 */
( function ( wp, cfg ) {
	if ( ! wp || ! wp.plugins || ! wp.element || ! wp.data || ! wp.hooks ) return;

	var el = wp.element.createElement;
	var Fragment = wp.element.Fragment;
	var useState = wp.element.useState;
	var useSelect = wp.data.useSelect;
	var useDispatch = wp.data.useDispatch;
	var C = wp.components;
	var editPostPkg = wp.editor && wp.editor.PluginDocumentSettingPanel ? wp.editor : wp.editPost;
	var PluginDocumentSettingPanel = editPostPkg.PluginDocumentSettingPanel;
	var PluginPrePublishPanel = editPostPkg.PluginPrePublishPanel;
	cfg = cfg || { themes: {}, genres: {} };

	var DEFS = { 'tpj-theme': cfg.themes || {}, 'tpj-genre': cfg.genres || {} };
	var muted = { color: '#757575', fontSize: '12px', lineHeight: 1.4, margin: '8px 0 0' };

	/* Cover image: one line of help under the panel. ---------------- */
	wp.hooks.addFilter( 'editor.PostFeaturedImage', 'tpj/cover-image-help', function ( Original ) {
		return function ( props ) {
			return el(
				Fragment,
				null,
				el( Original, props ),
				el( 'p', { style: muted }, 'Shown on cards across the site, and as the hero unless a hero image is set.' )
			);
		};
	} );

	/* Themes / Genres with definitions. ------------------------------ */
	function TermChecklist( props ) {
		var slug = props.slug;
		var defs = DEFS[ slug ];
		var terms = useSelect( function ( select ) {
			return select( 'core' ).getEntityRecords( 'taxonomy', slug, { per_page: -1, hide_empty: false, orderby: 'name' } );
		}, [ slug ] );
		var selected = useSelect( function ( select ) {
			return select( 'core/editor' ).getEditedPostAttribute( slug ) || [];
		}, [ slug ] );
		var editPost = useDispatch( 'core/editor' ).editPost;
		if ( ! terms ) return el( C.Spinner );
		var toggle = function ( id, on ) {
			var next = selected.filter( function ( x ) { return x !== id; } );
			if ( on ) next.push( id );
			var u = {};
			u[ slug ] = next;
			editPost( u );
		};
		return el(
			'div',
			null,
			terms.map( function ( t ) {
				var def = defs[ t.slug ];
				return el(
					'div',
					{ key: t.id },
					el( C.CheckboxControl, {
						label: t.name,
						checked: selected.indexOf( t.id ) !== -1,
						onChange: function ( on ) { toggle( t.id, on ); },
						__nextHasNoMarginBottom: true,
					} ),
					def ? el( 'p', { className: 'tpj-term-help' }, def ) : null
				);
			} ),
			slug === 'tpj-theme'
				? el( 'p', { style: muted }, 'Up to 3, only when the work is genuinely about the question.' )
				: el( 'p', { style: muted }, '1 or 2. Dominant genre first.' )
		);
	}

	wp.hooks.addFilter( 'editor.PostTaxonomyType', 'tpj/term-definitions', function ( Original ) {
		return function ( props ) {
			if ( DEFS[ props.slug ] && Object.keys( DEFS[ props.slug ] ).length ) {
				return el( TermChecklist, { slug: props.slug } );
			}
			return el( Original, props );
		};
	} );

	/* Shared state readers. ------------------------------------------ */
	function photographerCount() {
		var input = document.querySelector( 'input[name="tpj_photographer_ids"]' );
		if ( ! input ) return null; // picker not on screen: don't block
		try {
			var v = JSON.parse( input.value || '[]' );
			return Array.isArray( v ) ? v.length : 0;
		} catch ( e ) {
			return 0;
		}
	}

	function currentChecks( select ) {
		var ed = select( 'core/editor' );
		var meta = ed.getEditedPostAttribute( 'meta' ) || {};
		var genres = ed.getEditedPostAttribute( 'tpj-genre' ) || [];
		var themes = ed.getEditedPostAttribute( 'tpj-theme' ) || [];
		var cover = ed.getEditedPostAttribute( 'featured_media' ) || meta._tpj_hero_image_id;
		var pc = photographerCount();
		return [
			{ ok: genres.length > 0, label: 'Genre', block: true },
			{ ok: pc === null || pc > 0, label: 'Photographer credit', block: true },
			{ ok: Boolean( cover ), label: 'Cover image', block: true },
			{ ok: themes.length <= 3, label: 'Themes: 3 or fewer', block: false },
		];
	}

	/* Block publishing when required pieces are missing. ------------- */
	wp.hooks.addFilter( 'editor.preSavePost', 'tpj/required-fields', function ( edits ) {
		var select = wp.data.select;
		var ed = select( 'core/editor' );
		var status = ( edits && edits.status ) || ed.getEditedPostAttribute( 'status' );
		var publishing = status === 'publish' || status === 'future';
		if ( ! publishing || ed.isAutosavingPost() ) return edits;
		var missing = currentChecks( select ).filter( function ( c ) { return c.block && ! c.ok; } );
		if ( missing.length ) {
			throw new Error( 'Before publishing, add: ' + missing.map( function ( m ) { return m.label.toLowerCase(); } ).join( ', ' ) + '.' );
		}
		return edits;
	} );

	function Checklist() {
		var checks = useSelect( currentChecks, [] );
		return el(
			'ul',
			{ style: { margin: 0 } },
			checks.map( function ( c ) {
				return el(
					'li',
					{ key: c.label, style: { display: 'flex', gap: '8px', alignItems: 'center', margin: '4px 0', color: c.ok ? '#1e1e1e' : ( c.block ? '#b32d2e' : '#996800' ) } },
					el( 'span', { 'aria-hidden': true }, c.ok ? '✓' : '✕' ),
					c.label
				);
			} )
		);
	}

	/* Tag suggestions. ----------------------------------------------- */
	function imageUrls( select ) {
		var ed = select( 'core/editor' );
		var core = select( 'core' );
		var urls = [];
		var add = function ( id ) {
			var m = id ? core.getMedia( id ) : null;
			if ( m && m.source_url ) urls.push( ( m.media_details && m.media_details.sizes && m.media_details.sizes.large && m.media_details.sizes.large.source_url ) || m.source_url );
		};
		add( ed.getEditedPostAttribute( 'featured_media' ) );
		add( ( ed.getEditedPostAttribute( 'meta' ) || {} )._tpj_hero_image_id );
		var html = ed.getEditedPostContent() || '';
		var re = /<img[^>]+src=["']([^"']+)["']/gi;
		var m;
		while ( ( m = re.exec( html ) ) && urls.length < 5 ) urls.push( m[ 1 ] );
		return urls.filter( function ( u, i ) { return /^https?:/.test( u ) && urls.indexOf( u ) === i; } ).slice( 0, 5 );
	}

	function level( s ) {
		return s >= 80 ? 'High' : s >= 60 ? 'Medium' : 'Low';
	}

	function SuggestPanel() {
		var st = useState( { busy: false, error: null, data: null } );
		var state = st[ 0 ];
		var setState = st[ 1 ];
		var editPost = useDispatch( 'core/editor' ).editPost;
		var ctx = useSelect( function ( select ) {
			var ed = select( 'core/editor' );
			return {
				title: ed.getEditedPostAttribute( 'title' ),
				type: ed.getCurrentPostType(),
				intro: ( ed.getEditedPostAttribute( 'meta' ) || {} ).intro || '',
				content: ed.getEditedPostContent(),
				images: imageUrls( select ),
			};
		}, [] );

		if ( ! cfg.hasKey ) {
			return el( PluginDocumentSettingPanel, { name: 'tpj-suggest', title: 'Tag suggestions' },
				el( 'p', { style: muted }, cfg.isAdmin ? 'Add a Gemini API key in Settings → TPJ to turn this on.' : 'Ask an administrator to add an API key in Settings → TPJ.' ) );
		}

		var run = function () {
			setState( { busy: true, error: null, data: null } );
			wp.apiFetch( { path: '/tpj/v1/suggest-tags', method: 'POST', data: ctx } )
				.then( function ( data ) { setState( { busy: false, error: null, data: data } ); } )
				.catch( function ( e ) { setState( { busy: false, error: e.message || 'Request failed.', data: null } ); } );
		};

		var apply = function () {
			var d = state.data;
			editPost( {
				'tpj-genre': d.genres.filter( function ( x ) { return x.recommended && x.term_id; } ).map( function ( x ) { return x.term_id; } ),
				'tpj-theme': d.themes.filter( function ( x ) { return x.recommended && x.term_id; } ).map( function ( x ) { return x.term_id; } ),
			} );
		};

		var row = function ( x, defs ) {
			return el( 'li', { key: x.slug, style: { margin: '0 0 10px' } },
				el( 'div', { style: { display: 'flex', justifyContent: 'space-between', fontWeight: x.recommended ? 600 : 400 } },
					el( 'span', null, ( x.recommended ? '✓ ' : '' ) + x.slug.replace( /-/g, ' ' ).replace( /\b\w/g, function ( c ) { return c.toUpperCase(); } ) ),
					el( 'span', { style: { color: '#757575' } }, x.score + ' · ' + level( x.score ) ) ),
				el( 'div', { style: muted }, x.evidence ) );
		};

		return el(
			PluginDocumentSettingPanel,
			{ name: 'tpj-suggest', title: 'Tag suggestions' },
			el( C.Button, { variant: 'secondary', onClick: run, isBusy: state.busy, disabled: state.busy }, state.busy ? 'Reading the article…' : 'Suggest tags' ),
			state.error ? el( 'p', { style: { color: '#b32d2e', margin: '8px 0 0' } }, state.error ) : null,
			state.data
				? el( Fragment, null,
						el( 'h4', { style: { margin: '16px 0 8px' } }, 'Genres' ),
						el( 'ul', { style: { margin: 0 } }, state.data.genres.map( row ) ),
						el( 'h4', { style: { margin: '12px 0 8px' } }, 'Themes' ),
						state.data.themes.length ? el( 'ul', { style: { margin: 0 } }, state.data.themes.map( row ) ) : el( 'p', { style: muted }, '—' ),
						el( C.Button, { variant: 'primary', onClick: apply, style: { marginTop: '8px' } }, 'Apply ✓ tags' ),
						el( 'p', { style: muted }, 'Replaces the genres and themes checked above. You can still edit them.' ) )
				: null
		);
	}

	function Panels() {
		return el(
			Fragment,
			null,
			el( SuggestPanel ),
			PluginPrePublishPanel
				? el( PluginPrePublishPanel, { title: 'Ready to publish?', initialOpen: true }, el( Checklist ) )
				: null
		);
	}

	wp.plugins.registerPlugin( 'tpj-editor-experience', { render: Panels } );
} )( window.wp, window.tpjEditor );

/**
 * Photo layouts, by the names the team uses for the archive's [fig]
 * layouts. Each is an Image or Gallery block with a TPJ style preset, so
 * it can be switched later in Styles. The server turns these into the
 * same <figure class="fig fig-…"> markup as archive posts.
 */
( function ( wp ) {
	if ( ! wp || ! wp.blocks || ! wp.domReady ) return;
	var has = function ( attrs, style ) {
		return ( ' ' + ( ( attrs && attrs.className ) || '' ) + ' ' ).indexOf( ' is-style-' + style + ' ' ) !== -1;
	};
	wp.domReady( function () {
		// The site has no rounded photos.
		try { wp.blocks.unregisterBlockStyle( 'core/image', 'rounded' ); } catch ( e ) {}

		wp.blocks.registerBlockVariation( 'core/image', {
			name: 'tpj-photo-two-thirds',
			title: 'Photo, two-thirds',
			description: 'One photo at two-thirds of the page width, centred. For verticals and quieter frames.',
			icon: 'format-image',
			keywords: [ 'photo', 'two thirds', 'twothirds', 'fig' ],
			attributes: { className: 'is-style-fig-two-thirds' },
			scope: [ 'inserter', 'transform' ],
			isActive: function ( a ) { return has( a, 'fig-two-thirds' ); },
		} );
		wp.blocks.registerBlockVariation( 'core/image', {
			name: 'tpj-photo-margin',
			title: 'Photo in the margin',
			description: 'A small photo beside the text, which wraps around it. For portraits and details.',
			icon: 'align-pull-right',
			keywords: [ 'photo', 'margin', 'side', 'fig' ],
			attributes: { className: 'is-style-fig-margin' },
			scope: [ 'inserter', 'transform' ],
			isActive: function ( a ) { return has( a, 'fig-margin' ); },
		} );
		wp.blocks.registerBlockVariation( 'core/gallery', {
			name: 'tpj-photo-pair',
			title: 'Photo pair',
			description: 'Two photos side by side (two-up). Add more and they continue in pairs.',
			icon: 'columns',
			keywords: [ 'photo', 'two up', 'twoup', 'pair', 'diptych', 'fig' ],
			attributes: { className: 'is-style-fig-two-up' },
			scope: [ 'inserter', 'transform' ],
			isActive: function ( a ) { return has( a, 'fig-two-up' ); },
		} );
		wp.blocks.registerBlockVariation( 'core/gallery', {
			name: 'tpj-photo-trio',
			title: 'Photo trio',
			description: 'Three photos in a row (three-up).',
			icon: 'grid-view',
			keywords: [ 'photo', 'three up', 'threeup', 'trio', 'triptych', 'fig' ],
			attributes: { className: 'is-style-fig-three-up' },
			scope: [ 'inserter', 'transform' ],
			isActive: function ( a ) { return has( a, 'fig-three-up' ); },
		} );
	} );
} )( window.wp );

/**
 * "Add photo" panel for the Code editor. The Code editor has no inserter
 * or media button, so this panel picks photos from the Media Library and
 * types an archive-style [fig] shortcode at the cursor:
 *
 *   [fig class="two-up" caption="Line one<br />line two" new="1"]<img …/><img …/>[/fig]
 *
 * new="1" adds .fig-block, so captions sit 16px under the photos like
 * the Visual editor's layouts (old archive [fig]s don't carry it).
 * Captions are written with explicit <br />s because block posts skip
 * wpautop, so plain line breaks would collapse.
 */
( function ( wp ) {
	if ( ! wp || ! wp.plugins || ! wp.element || ! wp.data ) return;
	var el = wp.element.createElement;
	var useState = wp.element.useState;
	var useSelect = wp.data.useSelect;
	var C = wp.components;
	var pkg = wp.editor && wp.editor.PluginDocumentSettingPanel ? wp.editor : wp.editPost;
	var Panel = pkg && pkg.PluginDocumentSettingPanel;
	if ( ! Panel ) return;
	var muted = { color: '#757575', fontSize: '12px', lineHeight: 1.4, margin: '8px 0 0' };

	var LAYOUTS = [
		{ value: 'full', label: 'Image', help: 'One photo, full width.', cls: '', many: false },
		{ value: 'twoThirds', label: 'Photo, two-thirds', help: 'One photo, a bit narrower. Good for verticals.', cls: 'two-thirds', many: false },
		{ value: 'margin', label: 'Photo in the margin', help: 'Small photo with the text wrapping around it.', cls: 'margin', many: false },
		{ value: 'twoUp', label: 'Photo pair', help: 'Two side by side. Add more and they keep going in pairs.', cls: 'two-up', many: true, per: 2 },
		{ value: 'threeUp', label: 'Photo trio', help: 'Three in a row.', cls: 'three-up', many: true, per: 3 },
	];
	var byValue = function ( v ) { return LAYOUTS.filter( function ( l ) { return l.value === v; } )[ 0 ]; };

	var attr = function ( s ) {
		return String( s || '' ).replace( /&/g, '&amp;' ).replace( /"/g, '&quot;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
	};
	// Caption: keep simple tags (<strong>, <em>) as typed, make line breaks
	// explicit, and keep characters that would end the shortcode out.
	var captionAttr = function ( s ) {
		return String( s || '' ).trim()
			.replace( /"/g, '&quot;' ).replace( /\[/g, '&#91;' ).replace( /\]/g, '&#93;' )
			.replace( /\r\n?/g, '\n' ).replace( /\n/g, '<br />' );
	};

	function shortcode( layout, photos, caption ) {
		var l = byValue( layout );
		var open = '[fig' + ( l.cls ? ' class="' + l.cls + '"' : '' );
		var cap = captionAttr( caption );
		if ( cap ) open += ' caption="' + cap + '"';
		open += ' new="1"]';
		var imgs = photos.map( function ( p ) {
			return '<img class="alignnone size-full wp-image-' + p.id + '" src="' + attr( p.url ) + '" alt="' + attr( p.alt ) + '" />';
		} ).join( '' );
		return open + imgs + '[/fig]';
	}

	// Write into the Code editor's textarea through React's own setter, so
	// the editor records the change as if it had been typed.
	function insertAtCursor( text ) {
		var ta = document.querySelector( 'textarea.editor-post-text-editor' );
		if ( ! ta ) return false;
		var start = ta.selectionStart != null ? ta.selectionStart : ta.value.length;
		var end = ta.selectionEnd != null ? ta.selectionEnd : start;
		var before = ta.value.slice( 0, start );
		var after = ta.value.slice( end );
		var pre = before === '' || /\n\n$/.test( before ) ? '' : /\n$/.test( before ) ? '\n' : '\n\n';
		var post = after === '' || /^\n\n/.test( after ) ? '' : /^\n/.test( after ) ? '\n' : '\n\n';
		var chunk = pre + text + post;
		var setter = Object.getOwnPropertyDescriptor( window.HTMLTextAreaElement.prototype, 'value' ).set;
		setter.call( ta, before + chunk + after );
		ta.dispatchEvent( new Event( 'input', { bubbles: true } ) );
		var caret = before.length + chunk.length;
		ta.focus();
		ta.setSelectionRange( caret, caret );
		return true;
	}

	function AddPhotoPanel() {
		var mode = useSelect( function ( select ) {
			var ed = select( 'core/editor' );
			if ( ed && ed.getEditorMode ) return ed.getEditorMode();
			var ep = select( 'core/edit-post' );
			return ep && ep.getEditorMode ? ep.getEditorMode() : 'visual';
		}, [] );
		var s1 = useState( 'full' ), layout = s1[ 0 ], setLayout = s1[ 1 ];
		var s2 = useState( [] ), photos = s2[ 0 ], setPhotos = s2[ 1 ];
		var s3 = useState( '' ), caption = s3[ 0 ], setCaption = s3[ 1 ];
		var s4 = useState( null ), note = s4[ 0 ], setNote = s4[ 1 ];

		// Open the panel whenever the Code editor is on, so it's in view.
		wp.element.useEffect( function () {
			if ( mode !== 'text' ) return;
			var ed = wp.data.select( 'core/editor' );
			var name = 'tpj-add-photo/tpj-add-photo';
			if ( ed.isEditorPanelOpened && ! ed.isEditorPanelOpened( name ) ) {
				wp.data.dispatch( 'core/editor' ).toggleEditorPanelOpened( name );
			}
		}, [ mode ] );

		if ( mode !== 'text' ) return null;
		var l = byValue( layout );

		var choose = function () {
			if ( ! wp.media ) { setNote( { error: true, text: 'The Media Library didn’t load. Reload the page and try again.' } ); return; }
			var frame = wp.media( {
				title: l.many ? 'Choose photos for the ' + l.label.toLowerCase() : 'Choose a photo',
				button: { text: l.many ? 'Use these photos' : 'Use this photo' },
				library: { type: 'image' },
				multiple: l.many ? 'add' : false,
			} );
			frame.on( 'select', function () {
				var picked = frame.state().get( 'selection' ).toJSON().map( function ( a ) {
					return { id: a.id, url: a.url, alt: a.alt || '', thumb: ( a.sizes && a.sizes.thumbnail && a.sizes.thumbnail.url ) || a.url, caption: a.caption || '' };
				} );
				setPhotos( picked );
				setNote( null );
				if ( ! caption ) {
					var caps = picked.map( function ( p ) { return p.caption; } ).filter( Boolean );
					if ( caps.length ) setCaption( caps.join( '\n\n' ) );
				}
			} );
			frame.open();
		};

		var warn = null;
		if ( photos.length ) {
			if ( ! l.many && photos.length > 1 ) warn = 'This layout takes one photo. Only the first will be used.';
			else if ( l.many && photos.length % l.per ) warn = 'A ' + l.label.toLowerCase() + ' works in sets of ' + l.per + '. The last row will have ' + ( photos.length % l.per ) + '.';
		}

		var insert = function () {
			var use = l.many ? photos : photos.slice( 0, 1 );
			if ( insertAtCursor( shortcode( layout, use, caption ) ) ) {
				setPhotos( [] ); setCaption( '' );
				setNote( { text: 'Added where your cursor was. Preview to see it on the site.' } );
			} else {
				setNote( { error: true, text: 'Couldn’t find the Code editor. Switch to it (⋮ menu → Code editor) and try again.' } );
			}
		};

		return el( Panel, { name: 'tpj-add-photo', title: 'Add photo', initialOpen: true },
			el( 'p', { style: Object.assign( {}, muted, { margin: '0 0 12px' } ) }, 'Click in the text where the photo should go, then pick a layout and photos here.' ),
			el( C.RadioControl, {
				label: 'Layout',
				selected: layout,
				options: LAYOUTS.map( function ( x ) { return { value: x.value, label: x.label, description: x.help }; } ),
				onChange: function ( v ) { setLayout( v ); setNote( null ); },
			} ),
			el( 'div', { style: { marginTop: '12px' } },
				el( C.Button, { variant: 'secondary', onClick: choose }, photos.length ? 'Change photos' : ( l.many ? 'Choose photos' : 'Choose photo' ) ) ),
			photos.length
				? el( 'div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '8px' } },
					photos.map( function ( p ) { return el( 'img', { key: p.id, src: p.thumb, alt: '', style: { width: '56px', height: '56px', objectFit: 'cover' } } ); } ) )
				: null,
			warn ? el( 'p', { style: Object.assign( {}, muted, { color: '#8a6d00' } ) }, warn ) : null,
			el( 'div', { style: { marginTop: '12px' } },
				el( C.TextareaControl, {
					label: 'Caption',
					help: 'Shown under the photo' + ( l.many ? 's as one caption.' : '.' ) + ' Line breaks are kept.',
					value: caption,
					rows: 4,
					onChange: setCaption,
				} ) ),
			el( C.Button, { variant: 'primary', onClick: insert, disabled: ! photos.length }, 'Add to article' ),
			note ? el( 'p', { style: Object.assign( {}, muted, note.error ? { color: '#b32d2e' } : {} ) }, note.text ) : null
		);
	}

	wp.plugins.registerPlugin( 'tpj-add-photo', { render: AddPhotoPanel } );
} )( window.wp );
