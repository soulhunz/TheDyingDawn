const paths = {}
const tokenRim = 'M12 1 21.5 5.5v13L12 23 2.5 18.5v-13Z@@fill:currentColor;fill-opacity:.09;stroke:currentColor;stroke-opacity:.47;stroke-width:.85'
const brassInlay = 'M2.5 8V5.5L6 3.9m12 0 3.5 1.6V8M2.5 16v2.5L6 20.1m12 0 3.5-1.6V16@@fill:none;stroke:#bd8952;stroke-width:1.15;stroke-linecap:round'
const engravedInk = 'fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round'

function draw (names, path) {
  for (const name of names.split(' ')) {
    paths[name] = {
      icon: `${tokenRim}&&${brassInlay}&&${path}@@${engravedInk}@@translate(4.2 4.2) scale(.65)`
    }
  }
}

draw('menu_book', 'M3 5h15l3 3v12H5l-2-2zM6 5v15m3-5 4-4 2 2 3-1m-8 5h8m-5-9v.1')
draw('auto_stories', 'M12 6C9 3 5 3 2.5 4v14c4-1 7-.5 9.5 2 2.5-2.5 5.5-3 9.5-2V4c-2.5-1-6.5-1-9.5 2v14M5 8l4 1m-4 3 4 1m10-5-4 1m4 3-4 1')
draw('casino', 'M12 2.5 21 8v8l-9 5.5L3 16V8zM3 8l4.5 2.5L12 2.5l4.5 8L21 8M3 16l4.5-5.5h9L21 16m-13.5-5.5 4.5 11 4.5-11')
draw('view_in_ar', 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9')
draw('castle', 'M3 20V9h3V6l6-3 6 3v3h3v11zM8 20v-4a4 4 0 0 1 8 0v4M5 12h2m10 0h2M10 8h4m-2-1v2')
draw('map', 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16M5 15l2-3 2 1 3-5 3 5 3-3 1 1')
draw('grid_on', 'M3 3h18v18H3zm6 0v18m6-18v18M3 9h18M3 15h18')
draw('border_style', 'M3 5h18v14H3zm0 7h18M9 5v7m6-7v7m-3 0v7')
draw('explore', 'M12 2.5v2m0 15v2m9.5-9.5h-2m-15 0h-2M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM15.5 8.5l-2 5-5 2 2-5z')
draw('public', 'M2.5 16l5-6 3 3 4-7 7 10zM3 19h18m-14 3h10m-2-13 2 1 1-1')
draw('gps_fixed my_location', 'M12 3v4m0 10v4M3 12h4m10 0h4m-9-7 7 7-7 7-7-7zm0 4 3 3-3 3-3-3z')
draw('ads_click', 'M12 3a7 7 0 0 0-4 13l-3 4h14l-3-4a7 7 0 0 0-4-13zm0 4v5m-2.5-2.5h5M5 20v1h14v-1')
draw('mdi-sword-cross sports_kabaddi sports_martial_arts gavel', 'M3 3l4 1 11 11-3 3L4 7zM21 3l-4 1-4 4m8-5-1 4-4 4m-6 3-4 4-3-3 4-4m6 9 7-7m-2 4 3 3-1 1-3-3M3 21l3-3')
draw('workspace_premium', 'M12 2l8 5v10l-8 5-8-5V7zm-5 13 3-3 2 2 2-2 3 3m-7-5a2 2 0 0 1 4 0m-5 7h6')
draw('military_tech', 'M8 3h8l-1 7H9zm4 7 5 4-2 6H9l-2-6zm0 3v4m-2-2h4')
draw('shield', 'M12 2.5l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10v-6zM12 6v11')
draw('person person_search', 'M12 3c3 0 5 3 5 7l2 4-4 1c-1 2-5 2-6 0l-4-1 2-4c0-4 2-7 5-7zM8 17l-4 4h16l-4-4M10 12h4')
draw('group groups groups_3', 'M12 3l3 3-3 3-3-3zm-5 9h10l2 7H5zm-1-6L3 9l2 2m13-5 3 3-2 2M9 15h6')
draw('person_add group_add', 'M9 3l3 3-3 3-3-3zm-5 9h10l2 7H2zm14-7v8m-4-4h8')
draw('person_remove', 'M9 3l3 3-3 3-3-3zm-5 9h10l2 7H2zm11-3h7')
draw('pest_control', 'M4 4l4 4c2-2 6-2 8 0l4-4v7l-2 3-2 6H8l-2-6-2-3zM8 12l2 1m6-1-2 1m-4 4 2-1 2 1')
draw('bolt', 'M13 2 4 14h7l-1 8 10-13h-7z')
draw('auto_fix_high', 'M4 20 15 9l2 2L6 22zM15 3v4m-2-2h4m3 1v5m-2.5-2.5h5M8 4v5M5.5 6.5h5')
draw('auto_awesome star brightness_7 wb_sunny local_fire_department', 'M12 2l2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-3.3zM19 3v4m-2-2h4')
draw('flag', 'M5 22V3m0 1c5-4 9 4 15 0v10c-6 4-10-4-15 0m3-7 1 2 2 1')
draw('sailing', 'M11 3v13H3zm3 5 6 8h-6zM3 18h18l-3 3H6z')
draw('menu', 'M4 5h16v14H4zm7 0v14m-4-9h1m-1 4h1m6-4h3m-3 4h3')
draw('notes format_list_numbered', 'M4 4h16v16H4zM7 8h2m3 0h5M7 12h2m3 0h5M7 16h2m3 0h5')
draw('dashboard', 'M3 4h18v16H3zm5 0v16m8-16v16M8 9h8m-8 6h8')
draw('forum chat', 'M3 4h18v12h-9l-6 5v-5H3zM7 8h10M7 12h7')
draw('help help_outline', 'M5 4h14v16H5zm5 5a2 2 0 1 1 3 2c-1 .5-1 1-1 2m0 3h.1M3 7h2m-2 5h2m-2 5h2')
draw('info', 'M12 3l9 5v8l-9 5-9-5V8zm0 8v5m0-8h.1')
draw('search', 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm4.5 10.5L21 21M7 10h1')
draw('login', 'M13 3h7v18h-7M3 12h12m-4-4 4 4-4 4')
draw('logout', 'M11 3H4v18h7m-2-9h12m-4-4 4 4-4 4')
draw('lock', 'M5 10h14v11H5zm3 0V6a4 4 0 0 1 8 0v4m-4 4v3')
draw('lock_open', 'M5 10h14v11H5zm3 0V6a4 4 0 0 1 7-2.6M12 14v3')
draw('sensor_door', 'M5 21V4h14v17M2 21h20M8 21V6l8 2v13m-5-7h.1')
draw('save inventory_2 archive', 'M3 7h18v13H3zm0 0 2-3h14l2 3M3 11h18m-11 0v4h4v-4')
draw('backpack', 'M5 9a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v12H5zm4-4V3h6v2m-7 8h8v5H8z')
draw('badge', 'M4 5h16v15H4zm5-2h6v4H9zm-1 8h3v4H8m6-4h3m-3 4h3')
draw('history_edu edit', 'M4 20l16-16-1 7-8 7-4-1m1 4h12')
draw('content_copy', 'M8 7h12v14H8zm-4 9V3h12m-5 9h6m-6 4h6')
draw('delete layers_clear', 'M4 6h16m-14 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7')
draw('visibility preview', 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z')
draw('visibility_off', 'M3 3l18 18M2 12s1-2 4-4m4-2 2-.1c6 0 10 6 10 6s-1 2-4 4m-4 2-2 .1c-6 0-10-6-10-6')
draw('flashlight_on lightbulb', 'M12 2c3 4 4 6 2 8 4-1 5-4 5-4 2 7-1 10-7 10-4 0-7-2-6-6l3 2c0-4 1-7 3-10zM10 16l1 6h2l1-6')
draw('cloud blur_on', 'M3 17h18M5 13h14M3 9h18M8 5h8m-9 16h10')
draw('cloud_done', 'M3 16c-2-4 1-7 4-7 1-5 8-6 10 0 4 0 6 5 2 7M8 15l3 3 5-6')
draw('cloud_off', 'M3 3l18 18M4 17c-3-2-2-7 2-8m3-3c3-3 7-1 8 3 4 0 6 5 3 7m-5 1H4')
draw('wifi_tethering lan share', 'M12 4v6m0 0-7 5m7-5 7 5M9 2h6v4H9zM2 15h6v5H2zm14 0h6v5h-6z')
draw('tune', 'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h3m4 0h11M10 4h4v4h-4zm5 6h4v4h-4zm-9 6h4v4H6z')
draw('campaign', 'M4 9h5l10-5v14L9 14H4zm4 5 2 5h3l-2-4')
draw('send', 'M3 4l18 8-18 8 4-8zm4 8h14')
draw('link', 'M9 15l6-6m-7 3-3 3a3 3 0 0 0 4 4l3-3m0-8 3-3a3 3 0 0 1 4 4l-3 3')
draw('link_off', 'M3 3l18 18m-13-9-3 3a3 3 0 0 0 4 4l2-2m2-10 2-2a3 3 0 0 1 4 4l-3 3')
draw('add_location place', 'M12 3a6 6 0 0 0-6 6c0 4 6 12 6 12s6-8 6-12a6 6 0 0 0-6-6zm-2 6h4m-2-2v4')
draw('directions_walk open_with', 'M8 4l3 1-1 6-4 2-2-2zm8 8 3 1-1 6-4 2-2-2z')
draw('pan_hand', 'M7 13V6a1 1 0 0 1 2 0v5-7a1 1 0 0 1 2 0v7-8a1 1 0 0 1 2 0v8-5a1 1 0 0 1 2 0v7l2-3a1.4 1.4 0 0 1 2 1.8l-3 6.2c-.7 1.5-2.3 2.5-4 2.5h-1c-2.2 0-4-1.3-5.2-3l-2-3a1.2 1.2 0 0 1 1.8-1.6L7 15')
draw('bedtime', 'M18 15c-6 2-12-4-9-10a8 8 0 1 0 9 10zM18 3v6m-3-3h6')
draw('coffee', 'M4 6h13v8l-3 4H7l-3-4zm13 1h4v5l-4 2M3 21h17')
draw('theaters', 'M3 4h18v16H3zm0 11c4 0 5-6 5-11m13 11c-4 0-5-6-5-11')
draw('warning error priority_high', 'M12 3l10 18H2zm0 6v5m0 3h.1')
draw('healing favorite', 'M12 20 4 12C-1 6 8 1 12 7c4-6 13-1 8 5zM7 12h3l2-2 2 2h3')
draw('play_arrow', 'M8 4l13 8-13 8z')
draw('skip_next', 'M5 5l11 7-11 7zM19 5v14')
draw('stop', 'M5 5h14v14H5z')
draw('block', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12')
draw('close cancel', 'M6 6l12 12m0-12L6 18')
draw('check check_circle', 'M4 12l5 5L20 6')
draw('add bookmark_add', 'M5 12h14m-7-7v14')
draw('remove', 'M5 12h14')
draw('chevron_left keyboard_arrow_left', 'M15 5l-7 7 7 7')
draw('chevron_right keyboard_arrow_right', 'M9 5l7 7-7 7')
draw('expand_more arrow_drop_down keyboard_arrow_down', 'M5 9l7 7 7-7')
draw('expand_less keyboard_arrow_up', 'M5 15l7-7 7 7')
draw('arrow_forward', 'M3 12h17m-7-7 7 7-7 7')
draw('download', 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5')
draw('upload', 'M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5')
draw('crop', 'M6 2v16h16M2 6h16v16M9 9h6v6')
draw('sync restore refresh', 'M19 10a7 7 0 0 0-12-4L4 9m0-5v5h5m-4 5a7 7 0 0 0 12 4l3-3m0 5v-5h-5')
draw('more_vert', 'M12 5h.1m-.1 7h.1m-.1 7h.1')
draw('keyboard', 'M3 6h18v12H3zm3 4h.1m3 0h.1m3 0h.1m3 0h.1m3 0h.1M7 14h10')
draw('palette', 'M12 3a9 9 0 1 0 0 18c3 0 1-4 4-4 7 0 6-14-4-14zM7 9h.1m4-3h.1m4 1h.1m3 4h.1')
draw('precision_manufacturing', 'M3 20h18m-15 0 4-6-3-4 5-5 4 4-4 4 3 7m1-11 4 1m-4-1 1-4')
draw('animation', 'M8 4h12v12H8zm-4 4v12h12m-4-13 5 3-5 3z')
draw('fitness_center', 'M3 9v6m3-8v10m12-10v10m3-8v6M6 12h12')
draw('thumb_up', 'M4 11h4v9H4zm4 0 4-6V3l3 1v6h5l1 2-2 8H8')
draw('circle lens', 'M12 8l4 4-4 4-4-4zM12 10v4m-2-2h4')
draw('radio_button_unchecked', 'M12 8l4 4-4 4-4-4z')
draw('arrow_back', 'M21 12H4m7-7-7 7 7 7')
draw('arrow_upward', 'M12 20V4m-6 6 6-6 6 6')
draw('arrow_downward', 'M12 4v16m-6-6 6 6 6-6')
draw('first_page', 'M5 5v14m14-14-7 7 7 7')
draw('last_page', 'M19 5v14M5 5l7 7-7 7')
draw('check_token', 'M4 4h16v16H4zm3 8 3 3 7-7')
draw('empty_token', 'M4 4h16v16H4z')

// Illustrated relics from the setting. Broad silhouettes remain legible in a tab.
function relic (names, body, color, facets, light) {
  for (const name of names.split(' ')) {
    paths[name] = {
      icon: `${body}@@fill:${color};stroke:#39261e;stroke-width:.9;stroke-linejoin:round&&${facets}@@fill:${light}`
    }
  }
}

// Primordial Core fragments and the amber-clasped world ledger.
relic('bolt', 'M12 1 21 8 19 17 12 23 5 17 3 8Z', '#427f86',
  'M12 2 15 9 12 21 7 10ZM12 2 20 8 15 9ZM15 9 20 8 18 16 12 21Z', '#a8ded2')
relic('menu_book auto_stories', 'M3 4 17 2 21 5 21 19 7 22 3 19Z', '#784936',
  'M5 6 7 6 7 19 5 18ZM8 19 19 17 19 19 8 21ZM9 14 12 9 14 12 16 8 19 13ZM15 5 16 7 14 8 13 6Z', '#edc586')
// Salt golem, fogbound island chart, and a harborfolk core-steam cutter.
relic('pest_control', 'M2 5 7 8 10 3 14 3 17 8 22 5 21 15 17 20 7 20 3 15Z', '#6e7e92',
  'M4 7 8 10 9 15 5 13ZM11 4 13 4 15 10 12 13 9 10ZM16 10 20 7 19 13 15 15ZM9 17 15 17 13 20 11 20Z', '#c0e1dc')
relic('public map', 'M2 5 8 2 16 4 22 2 22 19 16 22 8 20 2 22Z', '#a87345',
  'M3 6 8 3 8 19 3 20ZM9 4 15 5 15 20 9 18ZM17 5 21 4 21 18 17 20ZM4 13 7 9 9 12 12 7 16 12 18 9 20 12 20 14 4 16Z', '#e9cc92')
relic('sailing', 'M2 15 6 15 8 6 11 13 14 9 14 6 17 6 17 13 22 14 19 20 7 21Z', '#755039',
  'M6 16 10 16 10 8 8 12ZM12 15 16 15 16 10 14 12ZM3 18 9 19 19 17 18 19 8 21ZM15 4 17 2 20 3 18 5Z', '#e1ba79')
relic('auto_fix_high', 'M3 20 13 10 12 6 16 2 21 3 22 8 18 12 15 12 5 22Z', '#765180',
  'M14 6 17 3 20 4 18 7 19 10 16 11ZM5 19 13 11 14 12 6 20Z', '#edc4f0')
relic('casino', 'M12 2 21 7 22 16 12 22 2 16 3 7Z', '#326772',
  'M12 3 8 10 16 10ZM3 8 7 11 3 15ZM21 15 17 11 21 8ZM9 12 15 12 12 20Z', '#a1d8c6')
relic('castle', 'M2 21V9l4-3 2-4 4 2 4-2 2 4 4 3v12Z', '#97633f',
  'M4 10l4-3 4 2 4-2 4 3v2l-4-3-4 2-4-2-4 3ZM9 21v-5l3-3 3 3v5Z', '#efcd93')
relic('group groups groups_3', 'M2 20 3 12l3-3 2 1V7l4-5 4 5v3l2-1 3 3 1 8-5 2H7Z', '#537771',
  'M10 7l2-3 2 3v3h-4ZM9 14l3-2 3 2v6H9ZM5 13l2-2 1 1v5H4ZM16 12l1-1 2 2 1 4h-4Z', '#d3c598')
relic('dawn_blades sports_kabaddi sports_martial_arts gavel', 'M2 2l5 2 5 5 5-5 5-2-2 6-5 5 6 6-2 3-7-6-7 6-2-3 6-6-5-5Z', '#895d4a',
  'M4 4l11 9-2 2L5 7ZM20 4l-5 4-2 3 2 1 4-5ZM4 16l4 4 1-1-4-4ZM16 19l4-3-1-1-4 3Z', '#e7c28e')
relic('workspace_premium', 'M12 1 21 6v12l-9 5-9-5V6Z', '#805637',
  'M5 16l4-4 3 3 3-3 4 4-7 4ZM9 11a3 3 0 0 1 6 0ZM11.5 4h1v2h-1Z', '#f3c980')

// Geography from the Novel Master snapshot: stepped harbor, salt flats, fractured world.
relic('ISL01', 'M2 19 5 14 8 14 8 9 10 9 10 4 12 2 14 4 14 9 17 9 17 14 20 14 22 19Z', '#826345',
  'M11 5h2v10h-2ZM6 15h4v2H5ZM14 15h4l1 2h-5ZM3 20h18l-2 2H5Z', '#9bd1c4')
relic('LND01', 'M2 18 6 8l5 2 3-5 5 4 3 9-4 3H6Z', '#b66947',
  'M6 9l4 2 4-5 4 3-5 3-4 1ZM2 18l6-3 3 2 5-3 6 4-6-1-4 4-3-3-4 2Z', '#efcb93')
relic('RFT01 blur_on SRC-VOD', 'M10 1 20 6 22 13 16 21 7 23 2 15 4 7Z', '#614974',
  'M12 3l5 5-4 4 3 2-7 7 2-7-4-3 4-3ZM5 8l2-2 1 2-2 2ZM17 16l2-3 1 2-2 3Z', '#dac2ee')
relic('auto_awesome SRC-MNA', 'M12 1c1 4 8 9 8 14a8 8 0 0 1-16 0c0-5 7-10 8-14Z', '#437991',
  'M8 14l3 1 2-4 2 5 3-1c-1 5-8 6-10-1ZM12 5l3 5-3-1-3 2Z', '#b3e8de')
relic('SRC-AUR', 'M2 17 5 5l5 2 2-5 2 5 5-2 3 12-10 5Z', '#9c523c',
  'M6 16l3-7 3 3 4-4-1 7 4 1-7 4Z', '#ffd69c')
relic('brightness_7 SRC-DIV', 'M4 12l3-7 5-3 5 3 3 7-8 10Z', '#8c7446',
  'M12 5l4 6-4 7-4-7Zm-6 6 1 2-1 2-1-2Zm12 0 1 2-1 2-1-2Z', '#fbdfa4')
relic('precision_manufacturing SRC-TEC', 'M9 2h6l1 3 4 1 3 5-3 3v4l-5 4-3-2-4 2-5-4v-4l-2-3 3-5 4-1Z', '#895f43',
  'M12 5l5 5-2 7-3 2-3-2-2-7ZM4 9l2-1v3H3Zm16 0 1 2h-3V8Z', '#a8d9ca')
relic('MON-006', 'M3 8l7 2 3-2 3-6 5 2-3 3-1 5-4 4 2 5h-3l-2-5-2 5H5l2-5Z', '#a87553',
  'M5 9l6 2 3-1-2 4H8Zm12-5 2 1-1 1-2-1Z', '#f5d5a1')
relic('MON-008', 'M3 9l3-5 5 1 3-3 5 4 3 6-2 6-4-1-1 5h-4l-2-4-3 2-4-4Z', '#788894',
  'M7 5l3 1-1 5-3 2-2-3Zm7-2 4 3-3 4-3-3Zm-3 11 4-2 3 3-4 2-2 4Z', '#d6ece0')
relic('MON-009', 'M2 12l5-6 5-4 5 4 5 6-5 6-5 4-5-4Z', '#6d4c78',
  'M4 12l5-4h6l5 4-5 4H9Zm8-2-2 2 2 2 2-2Z', '#efc5ed')
relic('FAC03', 'M12 2 21 7v10l-9 5-9-5V7Z', '#5f4b76',
  'M16 6a7 7 0 1 0 2 10 7 7 0 0 1-2-10Zm-1 3 1 2 2 1-2 1-1 2-1-2-2-1 2-1Z', '#d9bce8')
relic('FAC05', 'M12 2 20 6v10c0 2-4 5-8 6-4-1-8-4-8-6V6Z', '#58716a',
  'M7 8l5-3 5 3v7l-5 4-5-4Zm5 0-2 2v4h4v-4Z', '#eed29c')

// Cartouches and objects from the concept map: the World Tree, northern grove,
// salt railway, beacon lantern and the observatory of the eastern rifts.
relic('public', 'M12 1 21 6v12l-9 5-9-5V6Z', '#366e72',
  'M5 11c0-2 2-3 4-3 1-3 5-3 6-1 3 0 5 2 4 4l-5 2-1 4 4 2-5-1-5 1 4-2-1-4Z', '#f4d587')
relic('healing favorite', 'M12 1c5 4 8 8 8 13l-8 9-8-9c0-5 3-9 8-13Z', '#466e58',
  'M7 14c0-4 3-7 9-8 0 6-3 10-7 11l-2 3-1-1 6-8-5 3Z', '#d1df9c')
relic('restore sync refresh', 'M12 2c5 0 9 4 9 9l1 3-4 4-4-4 3-1a5 5 0 0 0-7-6L8 3ZM12 22c-5 0-9-4-9-9l-1-3 4-4 4 4-3 1a5 5 0 0 0 7 6l2 4Z', '#4d797a',
  'M10 3h4l3 2-2 1-5-1Zm0 16 5-1 2 1-3 2h-4Z', '#9edccc')
relic('flashlight_on lightbulb', 'M10 2h4l2 3v3l3 2v10l-7 3-7-3V10l3-2V5Z', '#6b6352',
  'M10 7h4v2h-4Zm-2 5 4-2 4 2v6l-4 2-4-2Z', '#a6e9d3')
relic('save archive', 'M3 7l4-4h11l3 4v13l-3 2H6l-3-2Z', '#925c3d',
  'M4 9h16v2H4Zm6 1h4v6h-4Zm-5 8h2v3H5Zm12 0h2v3h-2Z', '#eac185')
relic('search', 'M11 1 19 6v8l-3 3 5 4-2 2-6-5-2 1-8-5V6Z', '#806442',
  'M11 4 16 7v5l-5 4-5-4V7Zm0 3-2 4 2 2 2-2Z', '#a9e1dc')
relic('tune', 'M3 4h18v16H3Z', '#855337',
  'M5 7h14v1H5Zm0 4h14v1H5Zm0 4h14v1H5Zm3-9h3v3H8Zm6 4h3v3h-3Zm-5 4h3v3H9Z', '#edcb8e')
relic('MON-001', 'M2 5l4 1 2 6 2-2h4l2 2 2-6 4-1v5l-4 4 2 4-2 2-3-4-3 2-3-2-3 4-2-2 2-4-4-4Z', '#9b604c',
  'M3 7l3 1 1 3-3-2Zm18 0-3 1-1 3 3-2ZM10 12h4l2 2-4 2-4-2Z', '#ecba7e')
relic('MON-004', 'M12 2c5 0 8 5 8 10l2 7-5-1-3 4-4-4-5 2 1-6c-1-6 1-12 6-12Z', '#576e84',
  'M8 9l3 1-1 2-3-1Zm8 0 1 2-3 1-1-2ZM10 15l4-1 2 3-3-1-2 3Z', '#bfe6e1')
relic('MON-010', 'M12 1l4 7 4-3 1 11-5 5H8l-5-5L4 5l4 3Z', '#9a4b48',
  'M12 3l2 5-2 3-2-3ZM6 11l4 2-2 2-3-2Zm12 0 1 2-3 2-2-2ZM9 18l3-2 3 2Z', '#ffd29a')

export function tableIcon (name) {
  return Object.hasOwn(paths, name) ? paths[name] : undefined
}
