/* Froçaí ERP: your settings. Replace the PASTE_... values (see SETUP.md, steps 2 and 5).
   These values are not secrets. The database rules decide who can read or write. */
window.FROCAI_CONFIG={
  firebase:{
    apiKey:"AIzaSyDzSqqpm1asyZqmaR5CTDiwQcvoJ5-sIFc",
    authDomain:"frocai-erp.firebaseapp.com",
    projectId:"frocai-erp",
    appId:"1:845120622221:web:07d5ed68376b0379a49cc4",
    messagingSenderId:"845120622221"
  },
  /* the address of your Cloudflare Worker (step 5). Leave as is to switch sheet reading off. */
  claudeProxy:"PASTE_WORKER_URL"
};
