# Rzut – projektowanie mieszkania w 3D

Aplikacja webowa (React, three.js przez react-three-fiber, TypeScript). Działa w całości w przeglądarce, bez serwera i bez konta.

```
npm install
npm run dev      # http://localhost:5173
npm test         # testy geometrii
npm run build    # gotowa strona w dist/, do wrzucenia na dowolny hosting statyczny
npm run preview  # podgląd zbudowanej wersji
```

## Gdzie są dane

Projekty oraz własne meble i tekstury zapisują się same w IndexedDB tej przeglądarki. „Eksportuj” tworzy jeden plik `.rzut.json` z projektem i użytymi w nim własnymi modelami i teksturami; „Importuj” otwiera go na innym komputerze.

## Meble IKEA

Bryły są uproszczone i rysowane w kodzie według wymiarów produktów. To nie są oryginalne modele IKEA (firma nie udostępnia publicznego API). Przed zakupem sprawdź wymiary na ikea.pl.
Dokładny model można dodać samemu: Meble → Moje → Dodaj własny mebel (GLB, glTF, OBJ, STL).

## Kod

- `src/model` – dane projektu, geometria ścian, zapis
- `src/catalog` – katalog, generatory brył, tekstury
- `src/scene` – scena 3D, rzut 2D, obsługa myszy
- `src/ui` – panele i okna dialogowe

Nowy mebel to jeden wpis w `src/catalog/items.ts`.
