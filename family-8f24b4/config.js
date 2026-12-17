// Everything you might want to change lives here.
window.CONFIG = {
  // Paste the Apps Script "Web app" URL here after deploying apps-script/Code.gs.
  // Left empty, the page runs in TEST MODE: nothing is uploaded.
  endpoint: 'https://script.google.com/macros/s/AKfycbxdZc-ojmWQ21S5bHkRYib2n_k9iqW-t0P8uy_ql3dcx-GNVn5oitPkHaNyooR9goA-Vg/exec',
  // Must match KEY in apps-script/Code.gs.
  key: 'oLyI9Rov3s9t',

  her: 'Rumy',
  him: 'Hanif',
  herDate: '29 December',
  hisDate: '30 December',

  maxSeconds: 15, // hard stop; people are asked for about 10

  relations: {
    her: ['Mummy', 'Papa', 'Sister', 'Brother', 'Nani / Dadi', 'Nana / Dada', 'Aunty', 'Uncle', 'Cousin', 'Friend'],
    his: ['Mummy', 'Papa', 'Sister', 'Brother', 'Nani / Dadi', 'Nana / Dada', 'Aunty', 'Uncle', 'Cousin', 'Friend'],
  },

  // Everyone answers both questions for their side, one short video each.
  prompts: {
    her: [
      { id: 'h1', text: 'What makes Rumy so special to you?' },
      { id: 'h2', text: 'A few words for Hanif, as he becomes part of the family.' },
    ],
    his: [
      { id: 'm1', text: 'What makes Hanif so special to you?' },
      { id: 'm2', text: 'A few words for Rumy, as she becomes part of the family.' },
    ],
  },
};
