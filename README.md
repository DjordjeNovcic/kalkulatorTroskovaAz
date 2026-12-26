# Azimut troškovi

Mesečni troškovi kafića Azimut za 2027: dobavljači, fiksni i varijabilni.

Statična stranica. Posle prijave podaci se čuvaju u Firebase bazi (Firestore) i u telefonu, nikad na GitHubu. Vlasnik je upisan u `firestore.rules`, koji se nalepi u Firebase konzolu (Firestore → Rules). Ostali se registruju u aplikaciji, a vlasnik ih odobrava kad mu se na početnoj pojavi zahtev.

Firebase SDK je u `fb-1/` (Apache-2.0).

`licno/` je lična verzija iste aplikacije: bez dobavljača, svako se sam registruje i vidi samo svoje podatke.
