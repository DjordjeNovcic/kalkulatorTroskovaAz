# Azimut troškovi

Mesečni troškovi kafića Azimut za 2027: dobavljači, fiksni i varijabilni.

Statična stranica. Posle prijave podaci se čuvaju u Firebase bazi (Firestore) i u telefonu, nikad na GitHubu. Ko ima pristup određuje spisak User UID-ova u `firestore.rules`, koji se nalepi u Firebase konzolu (Firestore → Rules).

Čitanje računa sa slike radi u samom telefonu (`ocr-1/`: Tesseract.js, Apache-2.0, i zxing-wasm, MIT). Slike se ne šalju i ne čuvaju.

Firebase SDK je u `fb-1/` (Apache-2.0).
