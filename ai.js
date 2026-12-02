(function () {
  'use strict';

  /* ==========================================================================
     TABLE OF CONTENTS
     --------------------------------------------------------------------------
     1. Config & data        (groups, models, presets, tips)
     2. State & storage
     3. Helpers
     4. Prompt engine        (parts -> paragraph / structured / json)
     5. Rendering
     6. Clipboard & status
     7. Actions              (shots, presets, surprise, reset)
     8. Event wiring
     9. Theme
     10. Init
     ========================================================================== */


  /* ==========================================================================
     1. CONFIG & DATA
     ========================================================================== */

  var STORAGE_KEY = 'shotprompt.v1';
  var THEME_KEY = 'shotprompt.theme';

  /* The 7 "ingredients" the meter scores, in the order tips are suggested */
  var KEYS = ['subject', 'action', 'setting', 'shot', 'move', 'light', 'look'];

  var KEY_LABEL = {
    subject: 'Subject',
    action: 'Action',
    setting: 'Setting',
    shot: 'Shot type',
    move: 'Camera move',
    light: 'Lighting',
    look: 'Style'
  };

  var TIPS = {
    subject: 'Name one clear subject. Add one detail that sets it apart, like clothing or a prop.',
    action: 'Give the subject one simple action. Complex action sequences drift.',
    setting: 'Say where and when. Weather and background details help.',
    shot: 'Choose a shot type to control framing.',
    move: 'Add a camera move to stop the shot feeling static or random.',
    light: 'Pick a lighting style. It changes the mood more than any other choice.',
    look: 'Add a visual style so the model knows the finish you want.'
  };

  /* Chip groups rendered in the left column */
  var GROUPS = [
    { k: 'shot', label: 'Shot type', hint: 'how big the subject is in frame', multi: false, opts: [
      'Extreme wide shot', 'Wide establishing shot', 'Medium shot', 'Medium close-up', 'Close-up',
      'Extreme close-up', 'Over-the-shoulder shot', 'Low-angle shot', 'High-angle shot',
      "Bird's-eye view", 'POV shot', 'Dutch angle'
    ]},
    { k: 'move', label: 'Camera movement', hint: 'one move per shot works best', multi: false, opts: [
      'static locked-off camera', 'slow push-in', 'slow pull-out', 'pan left to right', 'tilt up',
      'tracking shot following the subject', 'orbiting arc around the subject', 'handheld, slight shake',
      'smooth gimbal glide', 'drone fly-over', 'crane up', 'whip pan', 'dolly zoom', 'rack focus'
    ]},
    { k: 'lens', label: 'Lens', hint: 'sets perspective and blur', multi: false, opts: [
      '14mm ultra-wide lens', '24mm wide lens', '35mm lens', '50mm lens', '85mm portrait lens',
      '135mm telephoto lens', 'macro lens', 'anamorphic lens with oval bokeh'
    ]},
    { k: 'light', label: 'Lighting and time of day', hint: 'the biggest mood lever', multi: false, opts: [
      'warm golden hour light', 'blue hour twilight', 'soft overcast light', 'hard midday sun',
      'neon-lit night', 'candlelight', 'soft studio key light', 'strong rim light and backlight',
      'volumetric light through fog', 'cold moonlight'
    ]},
    { k: 'look', label: 'Visual style', hint: 'pick up to two', multi: true, max: 2, opts: [
      'cinematic', '35mm film grain', '16mm film', 'documentary realism', 'black-and-white noir', 'anime',
      'VHS footage', 'glossy commercial polish', 'hyperreal 8K detail', 'claymation',
      'shallow depth of field', 'high contrast'
    ]},
    { k: 'mood', label: 'Mood', hint: '', multi: false, opts: [
      'calm', 'tense', 'joyful', 'melancholic', 'epic', 'eerie', 'intimate', 'energetic'
    ]}
  ];

  var RATIOS = ['16:9', '9:16', '1:1', '21:9', '4:5'];
  var DURS = [4, 5, 6, 8, 10, 15];

  /* neg: 'inline'   -> negative text is appended to the prompt
     neg: 'separate' -> shown in its own box (model has a negative field) */
  var MODELS = {
    generic: { name: 'Any model', words: 200, neg: 'inline',   tip: 'Up to about 200 words gives you room for a detailed shot.' },
    veo:     { name: 'Veo',       words: 200, neg: 'inline',   tip: 'Handles long, scene-style prose well. Put sound and dialogue in the prompt.' },
    sora:    { name: 'Sora',      words: 200, neg: 'inline',   tip: 'Likes rich, flowing descriptions. Describe what is visible rather than what is absent.' },
    runway:  { name: 'Runway',    words: 200, neg: 'inline',   tip: 'Short and direct usually wins. Lead with the camera move and subject.' },
    kling:   { name: 'Kling',     words: 200, neg: 'separate', tip: 'Keep the main prompt focused. Use the separate negative prompt box for exclusions.' },
    luma:    { name: 'Luma',      words: 200, neg: 'inline',   tip: 'Concise cinematic phrasing with one clear action reads best.' },
    pika:    { name: 'Pika',      words: 200, neg: 'separate', tip: 'Short prompts. Use the negative prompt field for exclusions.' }
  };

  var FORMATS = [['para', 'Paragraph'], ['struct', 'Structured'], ['json', 'JSON']];

  var PRESETS = [
    { n: 'Product hero', s: {
      subject: 'a matte black wireless speaker on a wet stone pedestal',
      action: 'a single water droplet slides down its surface',
      setting: 'a dark studio with a faint reflective floor',
      shot: 'Close-up', move: 'slow push-in', lens: '85mm portrait lens',
      light: 'strong rim light and backlight',
      look: ['glossy commercial polish', 'shallow depth of field'],
      mood: 'intimate', palette: 'deep black with cool blue highlights',
      audio: 'soft low hum, a quiet drip', negative: 'text, logos, watermark',
      ratio: '16:9', dur: 6
    }},
    { n: 'Documentary portrait', s: {
      subject: 'an elderly ceramicist with clay-dusted hands',
      action: 'shapes a bowl on a spinning wheel and glances at the camera',
      setting: 'a sunlit workshop with shelves of unfinished pots',
      shot: 'Medium close-up', move: 'static locked-off camera', lens: '50mm lens',
      light: 'soft overcast light',
      look: ['documentary realism', '35mm film grain'],
      mood: 'calm', palette: 'earthy browns and soft grey',
      audio: 'wheel turning, quiet room tone', negative: 'text overlays, distorted hands',
      ratio: '16:9', dur: 8
    }},
    { n: 'Epic landscape', s: {
      subject: 'a lone hiker with a red backpack',
      action: 'walks along a narrow ridge toward the horizon',
      setting: 'jagged snow peaks above a sea of clouds',
      shot: 'Extreme wide shot', move: 'drone fly-over', lens: '24mm wide lens',
      light: 'warm golden hour light',
      look: ['cinematic', 'high contrast'],
      mood: 'epic', palette: 'gold, ice blue and deep shadow',
      audio: 'wind, distant orchestral swell', negative: 'people in the distance, text',
      ratio: '21:9', dur: 10
    }},
    { n: 'Neon street', s: {
      subject: 'a courier on a bicycle in a transparent raincoat',
      action: 'weaves through slow traffic',
      setting: 'a rain-slicked city street at night with neon signs',
      shot: 'Low-angle shot', move: 'tracking shot following the subject', lens: '35mm lens',
      light: 'neon-lit night',
      look: ['cinematic', 'shallow depth of field'],
      mood: 'energetic', palette: 'magenta and cyan',
      audio: 'rain, tires hissing, distant synth', negative: 'readable signage, watermark',
      ratio: '16:9', dur: 6
    }},
    { n: 'Vertical social clip', s: {
      subject: 'a barista pouring steamed milk into a latte',
      action: 'draws a leaf pattern in the foam',
      setting: 'a bright corner cafe counter',
      shot: 'Extreme close-up', move: 'slow pull-out', lens: 'macro lens',
      light: 'soft studio key light',
      look: ['glossy commercial polish'],
      mood: 'calm', palette: 'creamy white and espresso brown',
      audio: 'milk pouring, cafe murmur', negative: 'text, extra hands',
      ratio: '9:16', dur: 5
    }}
  ];

  /* [subject, action, setting] */
  var SURPRISE_SCENES = [
    ['a street musician with a battered cello', 'plays under a flickering streetlamp', 'an empty subway platform at midnight'],
    ['a fox with frost on its whiskers', 'pauses and looks straight into the lens', 'a snowy birch forest at first light'],
    ['an astronaut in a scuffed white suit', 'plants a small green sprout in red dust', 'the surface of a quiet red planet'],
    ['a chef in a steamy kitchen', 'flames a pan of vegetables', 'a busy restaurant kitchen during the dinner rush'],
    ['a child in a paper crown', 'chases soap bubbles across the grass', 'a backyard on a late summer afternoon']
  ];

  /* Leading prepositions: if setting already starts with one, don't add "in" */
  var PREPOSITION = /^(in|at|on|inside|under|over|near|beside|along|across|above|below|behind|among|by|through|beneath)\b/i;


  /* ==========================================================================
     2. STATE & STORAGE
     ========================================================================== */

  function blank() {
    return {
      subject: '', action: '', setting: '', palette: '', audio: '', negative: '',
      shot: '', move: '', lens: '', light: '', look: [], mood: '',
      ratio: '16:9', dur: 8,
      model: 'generic', format: 'para', specs: false
    };
  }

  var state = blank();
  var shots = [];

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var saved = JSON.parse(raw);
        if (saved.state) state = Object.assign(blank(), saved.state);
        if (Array.isArray(saved.shots)) shots = saved.shots;
      }
    } catch (e) {}
    if (!Array.isArray(state.look)) state.look = [];
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: state, shots: shots }));
    } catch (e) {}
  }

  /* Keep the user's output settings, wipe the creative fields */
  function resetKeepingSettings() {
    return Object.assign(blank(), { model: state.model, format: state.format, specs: state.specs });
  }

  function deepCopy(obj) {
    return JSON.parse(JSON.stringify(obj));
  }


  /* ==========================================================================
     3. HELPERS
     ========================================================================== */

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function clean(s) { return String(s || '').trim().replace(/[\s.,;]+$/, ''); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function countWords(s) {
    var m = s.match(/\S+/g);
    return m ? m.length : 0;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function timecode(sec) {
    var h = Math.floor(sec / 3600);
    var m = Math.floor(sec % 3600 / 60);
    var s = sec % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s) + ':00';
  }

  /* A state copy without the aspect/duration line (used for word count + shots) */
  function withoutSpecs(s) {
    return Object.assign({}, s, { specs: false });
  }

  function hasSubjectOrAction(s) {
    return !!(clean(s.subject) || clean(s.action));
  }


  /* ==========================================================================
     4. PROMPT ENGINE
     ========================================================================== */

  /* Which of the 7 ingredients are filled in */
  function ingredients(s) {
    var have = {};
    KEYS.forEach(function (k) {
      have[k] = (k === 'look') ? s.look.length > 0 : !!clean(s[k]);
    });
    return have;
  }

  /* Normalise raw state into the phrases used by every output format */
  function parts(s) {
    var subj = clean(s.subject);
    var act = clean(s.action);
    var set = clean(s.setting);

    var lead = s.shot
      ? s.shot + ' of ' + (subj || 'your subject')
      : (subj || 'Your subject');

    var scene = cap(lead);
    if (act) scene += ' ' + act;
    if (set) scene += (act || subj ? ', ' : ' ') + (PREPOSITION.test(set) ? set : 'in ' + set);

    var cam = [];
    if (s.move) cam.push(s.move);
    if (s.lens) cam.push(s.lens);

    return {
      scene: scene,
      light: s.light ? clean(s.light) : '',
      camera: cam.join(', '),
      look: s.look.join(', '),
      mood: s.mood || '',
      palette: clean(s.palette),
      audio: clean(s.audio),
      negative: clean(s.negative)
    };
  }

  function paragraph(s) {
    var p = parts(s);
    var model = MODELS[s.model];
    var out = [p.scene + '.'];

    if (p.light) out.push('Lit by ' + p.light + '.');
    if (p.camera) out.push('Camera: ' + p.camera + '.');

    var style = [];
    if (p.look) style.push(p.look);
    if (p.mood) style.push(p.mood + ' mood');
    if (p.palette) style.push(p.palette + ' color palette');
    if (style.length) out.push(cap(style.join(', ')) + '.');

    if (p.audio) out.push('Audio: ' + p.audio + '.');
    if (s.specs) out.push('Aspect ratio ' + s.ratio + ', ' + s.dur + ' seconds.');
    if (p.negative && model.neg === 'inline') out.push('Avoid: ' + p.negative + '.');

    return out.join(' ');
  }

  function structured(s) {
    var p = parts(s);
    var model = MODELS[s.model];
    var subj = clean(s.subject);
    var act = clean(s.action);
    var set = clean(s.setting);
    var lines = [];

    lines.push('Subject: ' + (subj || '—'));
    if (act) lines.push('Action: ' + act);
    if (set) lines.push('Setting: ' + set);
    if (s.shot) lines.push('Shot: ' + s.shot);
    if (p.camera) lines.push('Camera: ' + p.camera);
    if (p.light) lines.push('Lighting: ' + p.light);
    if (p.look) lines.push('Style: ' + p.look);
    if (p.mood) lines.push('Mood: ' + p.mood);
    if (p.palette) lines.push('Palette: ' + p.palette);
    if (p.audio) lines.push('Audio: ' + p.audio);
    if (s.specs) {
      lines.push('Aspect ratio: ' + s.ratio);
      lines.push('Duration: ' + s.dur + 's');
    }
    if (p.negative && model.neg === 'inline') lines.push('Avoid: ' + p.negative);

    return lines.join('\n');
  }

  function jsonOut(s) {
    var p = parts(s);
    var o = { prompt: paragraph(withoutSpecs(s)) };

    if (p.negative) o.negative_prompt = p.negative;
    o.aspect_ratio = s.ratio;
    o.duration_seconds = s.dur;

    var cam = {};
    if (s.shot) cam.shot = s.shot;
    if (s.move) cam.movement = s.move;
    if (s.lens) cam.lens = s.lens;
    if (Object.keys(cam).length) o.camera = cam;

    if (p.light) o.lighting = p.light;
    if (p.look) o.style = s.look;
    if (p.mood) o.mood = p.mood;
    if (p.palette) o.palette = p.palette;
    if (p.audio) o.audio = p.audio;

    return JSON.stringify(o, null, 2);
  }

  function build(s) {
    if (s.format === 'struct') return structured(s);
    if (s.format === 'json') return jsonOut(s);
    return paragraph(s);
  }


  /* ==========================================================================
     5. RENDERING
     ========================================================================== */

  /* ---- 5.1 One-time builders (run at init) ------------------------------- */

  function renderGroups() {
    var host = $('groups');
    host.textContent = '';

    GROUPS.forEach(function (g) {
      var wrap = el('div', 'group');
      var label = el('div', 'lbl', g.label);
      if (g.hint) label.appendChild(el('span', 'hint', g.hint));
      wrap.appendChild(label);

      var chips = el('div', 'chips');
      chips.dataset.g = g.k;
      g.opts.forEach(function (opt) {
        var b = el('button', 'chip', cap(opt));
        b.type = 'button';
        b.dataset.v = opt;
        b.setAttribute('aria-pressed', 'false');
        chips.appendChild(b);
      });

      wrap.appendChild(chips);
      host.appendChild(wrap);
    });
  }

  function renderSeg(id, list, key, fmt) {
    var host = $(id);
    host.textContent = '';
    list.forEach(function (v) {
      var b = el('button', 'chip', fmt ? fmt(v) : v);
      b.type = 'button';
      b.dataset.v = v;
      b.dataset.seg = key;
      host.appendChild(b);
    });
  }

  function renderPresetButtons() {
    var host = $('presets');
    PRESETS.forEach(function (p, i) {
      var b = el('button', 'btn', p.n);
      b.type = 'button';
      b.dataset.p = i;
      host.appendChild(b);
    });
  }

  function renderModelOptions() {
    var sel = $('model');
    Object.keys(MODELS).forEach(function (k) {
      var o = el('option', '', MODELS[k].name);
      o.value = k;
      sel.appendChild(o);
    });
  }

  function renderFormatTabs() {
    var host = $('formats');
    FORMATS.forEach(function (f) {
      var b = el('button', '', f[1]);
      b.type = 'button';
      b.dataset.f = f[0];
      b.setAttribute('role', 'tab');
      host.appendChild(b);
    });
  }

  /* ---- 5.2 State -> DOM -------------------------------------------------- */

  function renderChipState() {
    GROUPS.forEach(function (g) {
      var host = document.querySelector('.chips[data-g="' + g.k + '"]');
      Array.prototype.forEach.call(host.children, function (b) {
        var on = g.multi
          ? state.look.indexOf(b.dataset.v) > -1
          : state[g.k] === b.dataset.v;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });

    ['ratio', 'dur'].forEach(function (k) {
      Array.prototype.forEach.call($(k).children, function (b) {
        b.setAttribute('aria-pressed', String(state[k]) === b.dataset.v ? 'true' : 'false');
      });
    });
  }

  function renderFields() {
    document.querySelectorAll('[data-k]').forEach(function (input) {
      // don't overwrite what the user is typing
      if (document.activeElement !== input) input.value = state[input.dataset.k] || '';
    });
    $('model').value = state.model;
    $('specs').checked = !!state.specs;
  }

  function renderOutput() {
    var model = MODELS[state.model];
    var out = $('out');

    out.value = build(state);
    out.placeholder = 'Your prompt appears here as you type and pick options.';

    // Show nothing until there is something meaningful to show
    if (!hasSubjectOrAction(state) && !state.shot && !state.move && !state.light) out.value = '';

    // Format tabs
    Array.prototype.forEach.call($('formats').children, function (b) {
      b.setAttribute('aria-selected', b.dataset.f === state.format ? 'true' : 'false');
    });

    // Timecode + word count
    $('tc').textContent = timecode(state.dur);
    var wc = out.value ? countWords(paragraph(withoutSpecs(state))) : 0;
    $('wc').textContent = wc + ' words';

    renderNegative(model);
    renderSettingsTag();
    renderMeter(model, wc);
  }

  function renderNegative(model) {
    var neg = clean(state.negative);
    var show = neg && model.neg === 'separate' && state.format !== 'json';
    $('negbox').hidden = !show;
    $('negtext').textContent = neg;
  }

  function renderSettingsTag() {
    var host = $('setin');
    host.textContent = '';
    if (!state.specs && state.format !== 'json') {
      host.appendChild(el('span', '', 'Set in tool: ' + state.ratio + ' · ' + state.dur + 's'));
    }
  }

  function renderMeter(model, wc) {
    $('modeltip').textContent = model.tip;

    var have = ingredients(state);
    var score = 0;
    var missing = [];
    KEYS.forEach(function (k) {
      if (have[k]) score++; else missing.push(k);
    });

    $('mscore').textContent = score + ' of ' + KEYS.length + ' ingredients';
    $('mbar').style.width = Math.round(score / KEYS.length * 100) + '%';

    // Length note
    var lenNote = $('mlen');
    if (wc > model.words) {
      lenNote.textContent = wc + ' words, suggested ' + model.words + ' or fewer for ' + model.name;
      lenNote.className = 'note warn';
    } else if (wc) {
      lenNote.textContent = wc + ' words, within ' + model.words + ' for ' + model.name;
      lenNote.className = 'note ok';
    } else {
      lenNote.textContent = '';
      lenNote.className = 'note';
    }

    // Next-step tip + missing chips
    $('mtip').textContent = missing.length
      ? TIPS[missing[0]]
      : 'All the core ingredients are in. Try a Surprise me or tweak the lens and mood.';

    var missingHost = $('missing');
    missingHost.textContent = '';
    missing.forEach(function (k) {
      missingHost.appendChild(el('span', 'chip', KEY_LABEL[k]));
    });
  }

  function renderShots() {
    var list = $('shots');
    list.textContent = '';

    shots.forEach(function (shot, i) {
      var li = el('li', 'shot');

      var head = el('div', 'shot-h');
      head.appendChild(el('span', '', 'Shot ' + (i + 1)));

      var actions = el('div');
      [['Copy', 'copy'], ['Edit', 'load'], ['Remove', 'del']].forEach(function (a) {
        var b = el('button', 'btn small', a[0]);
        b.type = 'button';
        b.dataset.a = a[1];
        b.dataset.i = i;
        actions.appendChild(b);
      });

      head.appendChild(actions);
      li.appendChild(head);
      li.appendChild(el('p', '', shot.text));
      list.appendChild(li);
    });

    $('shotcount').textContent = shots.length + (shots.length === 1 ? ' shot' : ' shots');
    $('shotempty').hidden = shots.length > 0;
  }

  function renderAll() {
    clearRefinement();
    renderChipState();
    renderFields();
    renderOutput();
    renderShots();
  }

  /* Called after any state change from user input */
  function changed() {
    clearRefinement();
    save();
    renderChipState();
    renderOutput();
  }


  /* ==========================================================================
     6. CLIPBOARD & STATUS
     ========================================================================== */

  var statusTimer;

  function say(msg) {
    var s = $('status');
    s.textContent = msg;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { s.textContent = ''; }, 2200);
  }

  function copyText(text, fallbackEl) {
    function fallback() {
      if (fallbackEl) { fallbackEl.focus(); fallbackEl.select(); }
      say('Press Ctrl+C or Cmd+C to copy');
    }

    if (!text) { say('Nothing to copy yet'); return; }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { say('Copied'); }, fallback);
    } else {
      fallback();
    }
  }


  /* ==========================================================================
     7. ACTIONS
     ========================================================================== */

  function copyMain() { copyText($('out').value, $('out')); }

  var refineController;
  var refineRequestId = 0;

  function clearRefinement() {
    refineRequestId++;
    if (refineController) {
      refineController.abort();
      refineController = null;
    }
    $('refinement').hidden = true;
    $('refined-output').value = '';
    $('refine-status').textContent = 'Your original prompt and selected features stay unchanged.';
    $('refine').disabled = false;
  }

  function refinePrompt() {
    var prompt = $('out').value.trim();
    if (!prompt) { say('Build a prompt first'); return; }

    if (refineController) refineController.abort();
    var requestId = ++refineRequestId;
    var controller = new AbortController();
    refineController = controller;

    var selectedFeatures = [];
    GROUPS.forEach(function (group) {
      var selected = group.multi ? state[group.k] : (state[group.k] ? [state[group.k]] : []);
      selectedFeatures = selectedFeatures.concat(selected);
    });

    $('refinement').hidden = false;
    $('refined-output').value = '';
    $('refine-status').textContent = 'Refining your prompt...';
    $('refine').disabled = true;

    fetch('/api/refine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: prompt,
        model: state.model,
        format: state.format,
        selectedFeatures: selectedFeatures
      }),
      signal: controller.signal
    }).then(function (response) {
      return response.json().then(function (body) {
        if (!response.ok) throw new Error(body.error || 'Gemini could not refine this prompt.');
        return body;
      });
    }).then(function (body) {
      if (requestId !== refineRequestId) return;
      if (typeof body.refinedPrompt !== 'string' || !body.refinedPrompt.trim()) {
        throw new Error('Gemini returned an invalid refined prompt.');
      }
      $('refined-output').value = body.refinedPrompt;
      $('refine-status').textContent = 'Alternative ready. Your original prompt and selected features stay unchanged.';
    }).catch(function (error) {
      if (error.name === 'AbortError' || requestId !== refineRequestId) return;
      $('refine-status').textContent = error.message || 'Could not refine the prompt. Please try again.';
    }).then(function () {
      if (requestId === refineRequestId) {
        refineController = null;
        $('refine').disabled = false;
      }
    });
  }

  function addShot() {
    if (!hasSubjectOrAction(state)) { say('Describe a subject first'); return; }
    shots.push({ text: paragraph(withoutSpecs(state)), state: deepCopy(state) });
    save();
    renderShots();
    say('Added as shot ' + shots.length);
  }

  function copyAllShots() {
    copyText(shots.map(function (s, i) { return 'Shot ' + (i + 1) + ': ' + s.text; }).join('\n\n'));
  }

  function clearShots() {
    shots = [];
    save();
    renderShots();
  }

  function resetForm() {
    state = resetKeepingSettings();
    save();
    renderAll();
    say('Cleared');
  }

  function loadPreset(index) {
    state = Object.assign(resetKeepingSettings(), deepCopy(PRESETS[index].s));
    save();
    renderAll();
    say('Recipe loaded');
  }

  function surprise() {
    var scene = pick(SURPRISE_SCENES);
    state.subject = scene[0];
    state.action = scene[1];
    state.setting = scene[2];

    GROUPS.forEach(function (g) {
      if (g.multi) {
        var shuffled = g.opts.slice().sort(function () { return Math.random() - 0.5; });
        state.look = shuffled.slice(0, 2);
      } else {
        state[g.k] = pick(g.opts);
      }
    });

    save();
    renderAll();
    say('New idea');
  }

  function shotAction(action, index) {
    if (action === 'copy') {
      copyText(shots[index].text);
    } else if (action === 'del') {
      shots.splice(index, 1);
      save();
      renderShots();
    } else if (action === 'load') {
      state = Object.assign(blank(), deepCopy(shots[index].state));
      save();
      renderAll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      say('Shot loaded');
    }
  }

  /* Toggle a chip. Multi groups keep a rolling window of `max` picks. */
  function toggleChip(group, value) {
    if (group.multi) {
      var i = state.look.indexOf(value);
      if (i > -1) {
        state.look.splice(i, 1);
      } else {
        state.look.push(value);
        if (state.look.length > group.max) state.look.shift();
      }
    } else {
      state[group.k] = state[group.k] === value ? '' : value;
    }
  }

  var suggestionTimer;
  var suggestionController;
  var suggestionRequestId = 0;

  function requestSuggestions() {
    clearTimeout(suggestionTimer);
    if (suggestionController) suggestionController.abort();

    var requestId = ++suggestionRequestId;
    var selected = {};
    var candidates = {};

    GROUPS.forEach(function (group) {
      var picked = group.multi ? state[group.k].slice() : (state[group.k] ? [state[group.k]] : []);
      if (picked.length) selected[group.k] = picked;
      var available = group.opts.filter(function (option) { return picked.indexOf(option) === -1; });
      if (available.length) candidates[group.k] = available;
    });

    var status = $('suggestion-status');
    var list = $('suggestion-list');
    list.textContent = '';

    if (!Object.keys(selected).length) {
      status.textContent = 'Choose a camera or look feature to get ideas.';
      return;
    }

    if (!Object.keys(candidates).length) {
      status.textContent = 'You have selected every available feature.';
      return;
    }

    status.textContent = 'Finding ideas...';
    suggestionTimer = setTimeout(function () {
      suggestionController = new AbortController();
      fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: {
            subject: state.subject,
            action: state.action,
            setting: state.setting
          },
          selected: selected,
          candidates: candidates
        }),
        signal: suggestionController.signal
      }).then(function (response) {
        return response.json().then(function (body) {
          if (!response.ok) throw new Error(body.error || 'Gemini suggestions are unavailable.');
          return body;
        });
      }).then(function (body) {
        if (requestId !== suggestionRequestId) return;
        if (!Array.isArray(body.suggestions)) throw new Error('Gemini returned an invalid suggestion response.');
        renderSuggestions(body.suggestions);
      }).catch(function (error) {
        if (error.name === 'AbortError' || requestId !== suggestionRequestId) return;
        status.textContent = error.message || 'Could not load suggestions. Please try again.';
      });
    }, 450);
  }

  function renderSuggestions(suggestions) {
    var host = $('suggestion-list');
    host.textContent = '';
    $('suggestion-status').textContent = suggestions.length
      ? 'Try one of these additions:'
      : 'No extra ideas yet. Try another feature.';

    suggestions.forEach(function (suggestion) {
      var group = GROUPS.filter(function (item) { return item.k === suggestion.key; })[0];
      if (!group || group.opts.indexOf(suggestion.value) === -1) return;

      var button = el('button', 'suggestion', '');
      button.type = 'button';
      button.dataset.suggestionKey = group.k;
      button.dataset.suggestionValue = suggestion.value;
      button.appendChild(el('b', '', group.label + ': ' + cap(suggestion.value)));
      if (suggestion.reason) button.appendChild(el('span', '', suggestion.reason));
      host.appendChild(button);
    });
  }


  /* ==========================================================================
     8. EVENT WIRING
     ========================================================================== */

  /* Text inputs bound with data-k */
  document.addEventListener('input', function (e) {
    var k = e.target.dataset && e.target.dataset.k;
    if (k) { state[k] = e.target.value; changed(); }
  });

  /* Delegated clicks for all dynamically built buttons */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;

    // Chip groups (shot, move, lens, light, look, mood)
    var chipHost = b.closest('.chips');
    if (chipHost && chipHost.dataset.g) {
      var group = GROUPS.filter(function (x) { return x.k === chipHost.dataset.g; })[0];
      toggleChip(group, b.dataset.v);
      changed();
      requestSuggestions();
      return;
    }

    if (b.dataset.suggestionKey) {
      var suggestionGroup = GROUPS.filter(function (x) { return x.k === b.dataset.suggestionKey; })[0];
      if (!suggestionGroup) return;
      toggleChip(suggestionGroup, b.dataset.suggestionValue);
      changed();
      requestSuggestions();
      return;
    }

    // Ratio / duration
    if (b.dataset.seg) {
      state[b.dataset.seg] = b.dataset.seg === 'dur' ? Number(b.dataset.v) : b.dataset.v;
      changed();
      return;
    }

    // Output format tabs
    if (b.dataset.f) {
      state.format = b.dataset.f;
      changed();
      return;
    }

    // Preset buttons
    if (b.dataset.p !== undefined) {
      loadPreset(Number(b.dataset.p));
      return;
    }

    // Per-shot Copy / Edit / Remove
    if (b.dataset.a) {
      shotAction(b.dataset.a, Number(b.dataset.i));
    }
  });

  /* Static buttons (desktop + mobile bar share handlers) */
  $('copy').addEventListener('click', copyMain);
  $('copy2').addEventListener('click', copyMain);
  $('refine').addEventListener('click', refinePrompt);
  $('copy-refined').addEventListener('click', function () {
    copyText($('refined-output').value, $('refined-output'));
  });
  $('add').addEventListener('click', addShot);
  $('add2').addEventListener('click', addShot);
  $('copyall').addEventListener('click', copyAllShots);
  $('clearall').addEventListener('click', clearShots);
  $('reset').addEventListener('click', resetForm);
  $('surprise').addEventListener('click', surprise);

  /* Selects / checkboxes */
  $('model').addEventListener('change', function (e) { state.model = e.target.value; changed(); });
  $('specs').addEventListener('change', function (e) { state.specs = e.target.checked; changed(); });


  /* ==========================================================================
     9. THEME
     ========================================================================== */

  function applyTheme(t) {
    if (t) document.documentElement.setAttribute('data-theme', t);
  }

  try { applyTheme(localStorage.getItem(THEME_KEY)); } catch (e) {}

  $('theme').addEventListener('click', function () {
    var current = document.documentElement.getAttribute('data-theme');
    var isDark = current
      ? current === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    var next = isDark ? 'light' : 'dark';

    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
  });


  /* ==========================================================================
     10. INIT
     ========================================================================== */

  load();

  renderGroups();
  renderSeg('ratio', RATIOS, 'ratio');
  renderSeg('dur', DURS, 'dur', function (v) { return v + 's'; });
  renderPresetButtons();
  renderModelOptions();
  renderFormatTabs();

  // First visit: show a worked example so the tool is never an empty shell.
  if (!hasSubjectOrAction(state) && !shots.length) {
    state = Object.assign(blank(), deepCopy(PRESETS[1].s));
  }

  renderAll();
})();
