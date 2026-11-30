/* MAGIC BAKERY – magyar receptfordítás
   A TheMealDB angol receptadatait a MyMemory fordító API segítségével magyarítja.
   A fordítás a böngészőben történik; az eredeti képek és receptazonosítók megmaradnak.
*/
(function () {
    "use strict";

    const FORDITO_API = "https://api.mymemory.translated.net/get";
    const forditasiGyorsitotar = new Map();
    let betoltesAzonosito = 0;

    function apiElem(id) {
        return document.getElementById(id);
    }

    function htmlSzoveg(szoveg) {
        const elem = document.createElement("textarea");
        elem.innerHTML = szoveg || "";
        return elem.value;
    }

    async function forditSzoveg(szoveg, nyelvpar) {
        const eredeti = String(szoveg || "").trim();
        if (!eredeti) return "";
        const kulcs = nyelvpar + ":" + eredeti;
        if (forditasiGyorsitotar.has(kulcs)) return forditasiGyorsitotar.get(kulcs);

        const parameterek = new URLSearchParams({
            q: eredeti.slice(0, 450),
            langpair: nyelvpar
        });

        try {
            const valasz = await fetch(FORDITO_API + "?" + parameterek.toString());
            if (!valasz.ok) throw new Error("A fordítószolgáltatás nem válaszolt.");
            const adat = await valasz.json();

            if (Number(adat.responseStatus) !== 200 || !adat.responseData || !adat.responseData.translatedText) {
                throw new Error(adat.responseDetails || "A fordítás nem érhető el.");
            }

            const forditas = htmlSzoveg(adat.responseData.translatedText);
            forditasiGyorsitotar.set(kulcs, forditas);
            return forditas;
        } catch (hiba) {
            console.warn("Fordítási hiba:", hiba);
            return eredeti;
        }
    }

    async function forditHosszuSzoveg(szoveg) {
        const bekezdesek = String(szoveg || "")
            .split(/\r?\n+/)
            .map(sor => sor.trim())
            .filter(Boolean);

        const forditottBekezdesek = [];

        for (const bekezdes of bekezdesek) {
            const mondatok = bekezdes.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [bekezdes];
            let csoport = "";
            const csoportok = [];

            mondatok.forEach(mondat => {
                const darab = mondat.trim();
                if (!darab) return;
                if ((csoport + " " + darab).trim().length > 430 && csoport) {
                    csoportok.push(csoport.trim());
                    csoport = darab;
                } else {
                    csoport += (csoport ? " " : "") + darab;
                }
            });
            if (csoport) csoportok.push(csoport.trim());

            const forditottCsoportok = [];
            for (const resz of csoportok) {
                forditottCsoportok.push(await forditSzoveg(resz, "en|hu"));
            }
            forditottBekezdesek.push(forditottCsoportok.join(" "));
        }

        return forditottBekezdesek;
    }

    function szovegesElem(tag, szoveg) {
        const elem = document.createElement(tag);
        elem.textContent = szoveg;
        return elem;
    }

    function forditasiMegjegyzes() {
        const statusz = apiElem("api-status");
        if (statusz) {
            statusz.textContent += " A magyar fordítás külső fordítószolgáltatással készül.";
        }
    }

    // Egyes nemzetközi süteménynevek tulajdonnevek, ezért a gépi fordító
    // változatlanul hagyhatja őket. Ezekhez természetes magyar megnevezést adunk.
    const magyarReceptnevek = {
        "Æbleskiver": "Dán töltött fánkgolyók",
        "Aebleskiver": "Dán töltött fánkgolyók",
        "Alfajores": "Dél-amerikai karamellás keksz",
        "Anzac Biscuits": "Ausztrál zabkeksz",
        "Anzac Cookies": "Ausztrál zabkeksz",
        "Apam balik": "Maláj töltött palacsinta",
        "Apple & Blackberry Crumble": "Almás-szedres morzsa",
        "Apple Frangipan Tart": "Almás-mandulás pite",
        "Apple Pie": "Almás pite",
        "Apple Cake": "Almatorta",
        "Apple crumble": "Almás morzsasütemény",
        "Apple and Blackberry Crumble": "Almás-szedres morzsa",
        "Banana Pancakes": "Banános palacsinta",
        "Brownies": "Csokoládés brownie",
        "Chocolate Cake": "Csokoládétorta",
        "Chocolate Cheesecake": "Csokoládés sajttorta",
        "Cheesecake": "Sajttorta",
        "Carrot Cake": "Répatorta",
        "Coconut Cake": "Kókusztorta",
        "Lemon Cake": "Citromtorta",
        "Lemon Meringue Pie": "Citromos habcsókos pite",
        "Pancakes": "Palacsinta",
        "Strawberry Cheesecake": "Epres sajttorta",
        "Vanilla Cake": "Vaníliatorta"
    };

    function magyarReceptnev(eredeti, forditas) {
        const nev = String(eredeti || "").trim();
        const kulcs = Object.keys(magyarReceptnevek).find(
            elem => elem.toLowerCase() === nev.toLowerCase()
        );
        return kulcs ? magyarReceptnevek[kulcs] : forditas;
    }

    // A receptek listáját magyar címekkel jeleníti meg.
    window.kartyakMegjelenitese = async function (etelek) {
        const kartyak = apiElem("api-cards");
        const receptDoboz = apiElem("api-recipe");
        const statusz = apiElem("api-status");
        if (!kartyak || !receptDoboz || !statusz) return;

        const aktualisBetoltes = ++betoltesAzonosito;
        kartyak.innerHTML = "";
        receptDoboz.hidden = true;
        receptDoboz.innerHTML = "";

        if (!etelek || etelek.length === 0) {
            statusz.textContent = "Sajnos nem találtam ilyen desszertet. Próbálj másik keresőszót!";
            return;
        }

        statusz.textContent = "Receptek fordítása és betöltése…";
        const forditottNevek = await Promise.all(
            etelek.map(etel => forditSzoveg(etel.strMeal, "en|hu"))
        );

        if (aktualisBetoltes !== betoltesAzonosito) return;

        etelek.forEach(function (etel, index) {
            const kartya = document.createElement("article");
            kartya.className = "card api-card";

            const kep = document.createElement("img");
            kep.src = etel.strMealThumb;
            kep.alt = forditottNevek[index];
            kep.loading = "lazy";

            const cim = szovegesElem("h3", forditottNevek[index]);

            const gomb = document.createElement("button");
            gomb.type = "button";
            gomb.textContent = "Recept megnyitása";
            gomb.addEventListener("click", function () {
                window.receptBetoltes(etel.idMeal);
            });

            kartya.append(kep, cim, gomb);
            kartyak.appendChild(kartya);
        });

        statusz.textContent = "Találatok: " + etelek.length + " recept. A receptek magyar fordításban jelennek meg.";
        forditasiMegjegyzes();
    };

    // A teljes desszertlista lekérése változatlanul a TheMealDB API-ból történik.
    window.desszertekBetoltese = async function () {
        const statusz = apiElem("api-status");
        const kartyak = apiElem("api-cards");
        if (!statusz || !kartyak) return;

        statusz.textContent = "Desszertek betöltése…";
        kartyak.innerHTML = "";

        try {
            const valasz = await fetch("https://www.themealdb.com/api/json/v1/1/filter.php?c=Dessert");
            if (!valasz.ok) throw new Error("A receptadatbázis nem válaszolt.");
            const adat = await valasz.json();
            await window.kartyakMegjelenitese(adat.meals);
        } catch (hiba) {
            statusz.textContent = "Nem sikerült betölteni a desszerteket. Ellenőrizd az internetkapcsolatot!";
            console.error("TheMealDB API hiba:", hiba);
        }
    };

    // A magyar keresőszót angolra fordítja, mert a TheMealDB keresője angol neveket használ.
    window.receptekKeresese = async function (keresettSzo) {
        const keres = String(keresettSzo || "").trim();
        const statusz = apiElem("api-status");
        const kartyak = apiElem("api-cards");
        const receptDoboz = apiElem("api-recipe");
        if (!statusz || !kartyak || !receptDoboz) return;

        if (!keres) {
            statusz.textContent = "Írj be egy keresőszót!";
            return;
        }

        statusz.textContent = "A keresés fordítása és a receptek keresése folyamatban…";
        kartyak.innerHTML = "";
        receptDoboz.hidden = true;

        try {
            const angolKeres = await forditSzoveg(keres, "hu|en");
            const cim = "https://www.themealdb.com/api/json/v1/1/search.php?s=" + encodeURIComponent(angolKeres);
            const valasz = await fetch(cim);
            if (!valasz.ok) throw new Error("A receptadatbázis nem válaszolt.");
            const adat = await valasz.json();
            await window.kartyakMegjelenitese(adat.meals);
        } catch (hiba) {
            statusz.textContent = "A keresés most nem sikerült. Próbáld újra később!";
            console.error("Receptkeresési hiba:", hiba);
        }
    };

    // A kiválasztott recept címét, hozzávalóit és elkészítését magyarra fordítja.
    window.receptBetoltes = async function (azonosito) {
        const statusz = apiElem("api-status");
        const receptDoboz = apiElem("api-recipe");
        if (!statusz || !receptDoboz) return;

        const aktualisBetoltes = ++betoltesAzonosito;
        statusz.textContent = "A recept magyar fordításának betöltése…";
        receptDoboz.hidden = true;
        receptDoboz.innerHTML = "";

        try {
            const valasz = await fetch("https://www.themealdb.com/api/json/v1/1/lookup.php?i=" + encodeURIComponent(azonosito));
            if (!valasz.ok) throw new Error("A receptadatbázis nem válaszolt.");
            const adat = await valasz.json();
            const etel = adat.meals && adat.meals[0];

            if (!etel) {
                statusz.textContent = "Ehhez a recepthez most nem érhető el részletes adat.";
                return;
            }

            const cim = await forditSzoveg(etel.strMeal, "en|hu");
            const kategoria = etel.strCategory ? await forditSzoveg(etel.strCategory, "en|hu") : "";
            const szarmazas = etel.strArea ? await forditSzoveg(etel.strArea, "en|hu") : "";

            const hozzavalokAdatok = [];
            for (let i = 1; i <= 20; i++) {
                const hozzavalo = etel["strIngredient" + i];
                const mennyiseg = etel["strMeasure" + i];
                if (hozzavalo && hozzavalo.trim()) {
                    hozzavalokAdatok.push({ mennyiseg: (mennyiseg || "").trim(), hozzavalo: hozzavalo.trim() });
                }
            }

            const forditottHozzavalok = [];
            for (const elem of hozzavalokAdatok) {
                const magyarHozzavalo = await forditSzoveg(elem.hozzavalo, "en|hu");
                const magyarMennyiseg = elem.mennyiseg
                    ? await forditSzoveg(elem.mennyiseg, "en|hu")
                    : "";
                forditottHozzavalok.push((magyarMennyiseg + " " + magyarHozzavalo).trim());
            }

            const forditottLeirasok = await forditHosszuSzoveg(etel.strInstructions || "");
            if (aktualisBetoltes !== betoltesAzonosito) return;

            receptDoboz.appendChild(szovegesElem("h2", cim));

            const kep = document.createElement("img");
            kep.src = etel.strMealThumb;
            kep.alt = cim;
            kep.loading = "lazy";
            receptDoboz.appendChild(kep);

            const meta = [kategoria, szarmazas].filter(Boolean).join(" · ");
            if (meta) receptDoboz.appendChild(szovegesElem("p", meta));

            receptDoboz.appendChild(szovegesElem("h3", "Hozzávalók"));
            const lista = document.createElement("ul");
            forditottHozzavalok.forEach(elem => lista.appendChild(szovegesElem("li", elem)));
            receptDoboz.appendChild(lista);

            receptDoboz.appendChild(szovegesElem("h3", "Elkészítés"));
            forditottLeirasok.forEach(bekezdes => receptDoboz.appendChild(szovegesElem("p", bekezdes)));

            const vissza = document.createElement("button");
            vissza.type = "button";
            vissza.className = "button back-button";
            vissza.textContent = "Vissza a desszertekhez";
            vissza.addEventListener("click", function () {
                receptDoboz.hidden = true;
                apiElem("api-cards").scrollIntoView({ behavior: "smooth", block: "start" });
            });
            receptDoboz.appendChild(vissza);

            receptDoboz.hidden = false;
            statusz.textContent = "A recept magyar fordítása elkészült. A gépi fordítást érdemes ellenőrizni.";
            receptDoboz.scrollIntoView({ behavior: "smooth", block: "start" });
        } catch (hiba) {
            statusz.textContent = "A recept betöltése nem sikerült. Próbáld újra később!";
            console.error("Receptbetöltési hiba:", hiba);
        }
    };

    // A kereső és a desszertgomb eseményeit az eredeti script.js már kezeli.
    const keresoMezo = apiElem("recipe-search");
    if (keresoMezo) {
        keresoMezo.placeholder = "Keress magyarul, például: csokoládétorta, puding, sajttorta…";
    }

})();
