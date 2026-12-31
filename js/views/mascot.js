/** Mascote original do Meu Cutting, desenhado em SVG: um bichinho redondo e musculoso. */
(function () {
  const MC = window.MC;

  /** mood: party | cheer | calm | sleep. days: recompensas desbloqueadas (números de dias). */
  function svg(mood = 'calm', days = [], label = 'Mascote') {
    const has = (n) => days.includes(n);
    const flex = mood === 'party' || has(7);
    const body = has(30) ? '#bfe6ff' : '#5aa2ff', shade = has(30) ? '#86c3f2' : '#2f6fd6', belly = has(30) ? '#eefaff' : '#b9d8ff';
    const ink = '#0b1424';
    const arm = (side) => {
      const m = side < 0 ? '' : 'translate(200 0) scale(-1 1)';
      return flex
        ? `<g transform="${m}"><g class="arm"><path d="M62 112 C40 118 22 112 24 92 L28 72" fill="none" stroke="${shade}" stroke-width="18" stroke-linecap="round"/><ellipse cx="39" cy="103" rx="17" ry="14" fill="${body}"/><circle cx="29" cy="68" r="13" fill="${body}"/><path d="M22 66h13M23 73h12" stroke="${shade}" stroke-width="2.5" stroke-linecap="round"/></g></g>`
        : `<g transform="${m}"><g class="arm"><path d="M64 112 C42 116 36 134 40 150" fill="none" stroke="${shade}" stroke-width="18" stroke-linecap="round"/><ellipse cx="48" cy="118" rx="15" ry="13" fill="${body}"/><circle cx="41" cy="153" r="13" fill="${body}"/></g></g>`;
    };
    const eyes = mood === 'sleep' ? `<path d="M76 82q8 6 16 0M108 82q8 6 16 0" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`
      : mood === 'party' ? `<path d="M76 84q8 -10 16 0M108 84q8 -10 16 0" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`
      : `<g class="eyes"><circle cx="84" cy="81" r="7" fill="${ink}"/><circle cx="116" cy="81" r="7" fill="${ink}"/><circle cx="86.5" cy="78.5" r="2.4" fill="#fff"/><circle cx="118.5" cy="78.5" r="2.4" fill="#fff"/></g>
         ${mood === 'cheer' ? `<path d="M74 70l18 -5M126 70l-18 -5" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>` : ''}`;
    const mouth = mood === 'party' ? `<path d="M86 94q14 22 28 0z" fill="${ink}"/><path d="M93 104q7 -5 14 0q-7 7 -14 0" fill="#ff8fa3"/>`
      : mood === 'sleep' ? `<circle cx="100" cy="99" r="4" fill="${ink}"/>`
      : `<path d="M90 96q10 ${mood === 'cheer' ? 7 : 10} 20 0" fill="none" stroke="${ink}" stroke-width="3.5" stroke-linecap="round"/>`;
    return `<svg class="mascot ${mood}" viewBox="0 0 200 200" role="img" aria-label="${MC.util.esc(label)}">
      <ellipse cx="100" cy="186" rx="52" ry="7" fill="#000" opacity=".3"/>
      <g class="pet-body">
        ${has(60) ? '<path d="M68 96 C40 130 36 168 46 180 C70 170 130 170 154 180 C164 168 160 130 132 96Z" fill="#0755c9"/>' : ''}
        <rect x="70" y="150" width="22" height="34" rx="11" fill="${shade}"/><rect x="108" y="150" width="22" height="34" rx="11" fill="${shade}"/>
        ${arm(-1)}${arm(1)}
        <path d="M66 52 L60 24 L86 40Z M134 52 L140 24 L114 40Z" fill="${shade}" stroke="${shade}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M100 36 C134 36 146 62 144 92 C152 106 152 122 144 138 C136 160 120 168 100 168 C80 168 64 160 56 138 C48 122 48 106 56 92 C54 62 66 36 100 36Z" fill="${body}"/>
        <ellipse cx="100" cy="138" rx="30" ry="24" fill="${belly}"/>
        <path d="M100 126v26M85 134q15 6 30 0M87 146q13 5 26 0" fill="none" stroke="${shade}" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M62 110q14 14 36 6M138 110q-14 14 -36 6" fill="none" stroke="${shade}" stroke-width="3" stroke-linecap="round"/>
        ${eyes}${mouth}
        <ellipse cx="68" cy="95" rx="7" ry="4" fill="#ff8fa3" opacity=".55"/><ellipse cx="132" cy="95" rx="7" ry="4" fill="#ff8fa3" opacity=".55"/>
        ${has(15) ? '<path d="M62 60 Q100 46 138 60 L137 70 Q100 57 63 70Z" fill="#fbbf24"/><path d="M137 62l18 -6 -6 12 8 8 -20 -4Z" fill="#fbbf24"/>' : ''}
        ${has(100) ? '<path d="M80 40 L78 14 L91 27 L100 8 L109 27 L122 14 L120 40Z" fill="#ffd54a" stroke="#b98900" stroke-width="2" stroke-linejoin="round"/><circle cx="100" cy="31" r="4" fill="#ff6b6b"/>' : ''}
      </g>
      ${mood === 'party' ? '<g class="confetti" stroke-width="4" stroke-linecap="round"><path d="M22 34l8 8" stroke="#fbbf24"/><path d="M172 30l-7 9" stroke="#34d399"/><path d="M40 12l2 10" stroke="#f87171"/><path d="M160 58l11 -3" stroke="#8cc3f7"/><path d="M18 140l10 -2" stroke="#34d399"/><path d="M180 130l-9 -6" stroke="#fbbf24"/></g>' : ''}
      ${mood === 'sleep' ? '<text x="142" y="46" fill="#9aa2b1" font-size="18" font-weight="700">z z</text>' : ''}
    </svg>`;
  }

  MC.mascot = svg;
})();
