# Azimut troškovi

Mesečni troškovi kafića Azimut za 2027: dobavljači, fiksni i varijabilni.

Statična stranica. Posle prijave podaci se čuvaju u Firebase bazi (Firestore) i u telefonu, nikad na GitHubu. Ko ima pristup određuje spisak User UID-ova u `firestore.rules`, koji se nalepi u Firebase konzolu (Firestore → Rules).

Firebase SDK je u `fb-1/` (Apache-2.0).

Unos glasom (`voice.js`): prepoznavanje govora radi telefon ili pregledač, a rečenica se tumači u aplikaciji.

Podsetnik mejlom šalje Google Apps Script iz `podsetnik/`, na nalogu vlasnika Firebase projekta. Uputstvo je u aplikaciji: Moj profil → Podsetnik mejlom.
