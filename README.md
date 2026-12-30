# Wobbly Turnip Observatory

Interactive restaurant directories for San Francisco, New York City, and Mexico City, with price tiers, Google ratings and review counts, and a filterable map. SF/NYC also include numeric Infatuation scores where published. Taipei combines iFoodie recommendations with a Google Maps directory. Tokyo adds a Tabelog index with overall scores, review counts and local price tiers. Mexico City includes a November 4–9 trip itinerary with a day-by-day route map.

[San Francisco](https://vayunalapati.github.io/wobbly-turnip-observatory/) · [New York City](https://vayunalapati.github.io/wobbly-turnip-observatory/nyc.html) · [Tokyo](https://vayunalapati.github.io/wobbly-turnip-observatory/tokyo.html) · [Taipei](https://vayunalapati.github.io/wobbly-turnip-observatory/taipei.html) · [Mexico City restaurants](https://vayunalapati.github.io/wobbly-turnip-observatory/mexico-city.html) · [Mexico City itinerary & map](https://vayunalapati.github.io/wobbly-turnip-observatory/mexico-city/)

On phones, a full-width search, compact score cards, and a native filter sheet keep browsing compact. List/map switching and the city picker stay easy to reach. Lists show 50 entries per page. Addresses, source matching evidence, and review links are available under Details & links. Select a restaurant name to focus it on the map; tapping an individual pin preserves the map view. Nearby locations form clusters that expand when tapped. Individual dots show the view’s primary rating (Tabelog, Infatuation, or Google); clusters show place counts. Click or tap outside a popup to close it. Tokyo Google Maps links search by restaurant name and public address.

## Nearby restaurants and shop types

Choose your city, then tap **Near me** to sort by straight-line distance. The default search covers one mile in San Francisco and New York or two kilometers in Mexico City, Taipei and Tokyo. Use the radius menu to widen the search or select **Any distance**. The blue dot marks the search center. Pan the map and tap **Search here** to use the map center without device location. Tap the active location button again to clear it. Filters apply to both views.

The browser requests a single position only after a tap. The site calculates distances in memory and does not save coordinates or include them in links. Map tiles are requested for the visible area. Distances are approximate and do not account for streets or transit.

**Type or cuisine** groups specialties such as Bakery and Ramen. Counts reflect the other active filters. Each record has one or more `shop_types` derived from Tabelog or Infatuation categories, review descriptions, venue names and previously matched Google Maps categories where available. Some entries have only broad cuisine or venue labels. The original cuisine field remains available in the download.

## Data

- SF: 2,367 unique review entries across 95 pages of [The Infatuation SF directory](https://www.theinfatuation.com/san-francisco/reviews), refreshed December 2, 2026, with a new Google search for every entry. 2,281 entries have a matched Google rating and review count; 86 remain unresolved.
- NYC: 4,737 unique review entries across 190 pages of [The Infatuation New York directory](https://www.theinfatuation.com/new-york/reviews), including 1,785 scored reviews. Google searches on September 29, 2026 include every directory entry. NYC defaults to the five boroughs; the entire directory also includes nearby and other locations.

Each record includes source links and Google lookup timestamps. Ratings are a snapshot and do not refresh automatically. Unresolved Google matches remain flagged; approximate map locations use Infatuation coordinates. A matched listing without an available rating or review count keeps that field blank. Inclusion does not establish current operating status. Separate reviewed branches remain separate entries.

NYC boroughs use source ZIP codes and city labels, with four source-linked corrections. Restaurant names, addresses, scores, and prices come from The Infatuation. Google matches use name and address or nearby coordinates; individually verified exceptions include their evidence links.

Restaurant maps: [MapLibre GL JS](https://maplibre.org/maplibre-gl-js/docs/) with [OpenFreeMap](https://openfreemap.org/) vector tiles, with OpenMapTiles and OpenStreetMap attribution on the map. The map library loads when the Map view is first opened. No API key is required. Itinerary pages keep their existing map providers.

## Hosting

Static HTML and JSON, with no build step or backend. GitHub Pages publishes the root of the main branch. Restaurant views share restaurant-app.js and restaurant-styles.css. To update the site, commit the revised HTML, shared assets, and any updated JSON snapshots. Run the restaurant interaction checks with `node tests/restaurant-app.mjs`.

## Mexico City itinerary

The `mexico-city/` folder contains the November 4–9, 2026 trip plan, including a sunrise Teotihuacán balloon flight on Friday, November 6. Map links, official booking links, and a print view are included. Reservations remain pending. Run its small self-check with `node mexico-city/test.mjs`.

Mexico City restaurant coverage: all 266 reviews across 11 Infatuation directory pages, searched on Google October 18, 2026. 261 listings have a confident branch match plus a rating and review count; five unresolved entries remain flagged. Numeric Infatuation scores are not published for this directory and remain null. Google matching evidence and timestamps are included in `infatuation-mexico-city-google-restaurants.json`.

## China itinerary

[China · November 13–24, 2026](https://vayunalapati.github.io/wobbly-turnip-observatory/china/) adds a 12-day itinerary with a whole-trip transport map, day-by-day stop maps, two full Hong Kong days, and three nights in the same Wulingyuan hotel. See [the China page notes](china/README.md) for data, map assumptions, and checks.

## Taipei · iFoodie and Google Maps

[Taipei](taipei.html) opens in **Recommended** with 7,865 ranked places across 12 districts. Each has at least one food blog post and a matched Google listing. This site combines [iFoodie’s Taipei lists](https://ifoodie.tw/best/台北市), using the best available cuisine or district position per place. Ties favor more blog posts, then a higher iFoodie rating. Each rank links to its source list. The combined order is specific to this site.

The December 31, 2026 Taipei snapshot uses 980 pages across district searches and 45 food categories, up to seven pages per category and 67 per district search. We use iFoodie's rating or popularity orders. Positions and availability can change. We linked 7,958 of 10,098 candidate entries to Google places using location, name, address, type and review evidence. Automated matching can miss or misidentify branches.

**All restaurants** retains 25,439 Google listings and starts with the most reviewed. Both collections support independent ranges for ratings, review counts, food blog posts and average spend per person in NT$. iFoodie blog posts can overlap with user reviews. A dash indicates missing data. Individual map pins show the iFoodie rating in Recommended and the Google rating in All restaurants. The [download](taipei-google-restaurants.json) includes both sources where available.

The snapshot combines geographic, street and cuisine searches in English and Traditional Chinese. Taiwan’s [business register](https://data.gov.tw/dataset/9400) helped identify streets for follow-up searches. The index includes dining venues, food stalls, bakeries, cafés and bars with Taipei City addresses. Google place IDs distinguish branches and link to the named location. Google limits search results, so some businesses may be absent. Counts, dates and district totals are in the download.

## Tokyo · Tabelog

Tokyo uses Tabelog overall scores out of 5, with a hard inclusion floor of 3.70. The December 18, 2026 collection covers **1,725 unique qualifying listings**, including **242 above 4.00**. All **31 official Tokyo areas** were paginated through the cutoff, across **106 ranking pages**. Each area was followed until a page contained a score below 3.70; only qualifying entries were retained. This avoids the 60-page cap on the citywide ranking. Branches are deduplicated by canonical Tabelog restaurant ID; each record retains its score, review count, budgets, source page and retrieval timestamp. Ratings are a collection-window snapshot.

Map pins use branch-specific Tabelog venue coordinates. The downloadable JSON records the location source and check date, plus mapped/total counts. All entries now have map coordinates: 1,716 from Tabelog, seven matched public Google listings, and two public-address estimates, shown in amber. Details retain supporting sources; address estimates do not establish the restaurant entrance.

Tokyo uses local $–$$$$ tiers based on the lower bound of the per-person JPY budget: $ below ¥2,000, $$ ¥2,000–4,999, $$$ ¥5,000–9,999, $$$$ ¥10,000+. Dinner is preferred, with lunch as fallback; both original budgets remain in the details and downloadable JSON. These are derived local tiers, not USD amounts or Infatuation-assigned prices. The score, review-count and name filters apply to Tabelog data. Tokyo’s maximum-price filter includes cheaper tiers and excludes unknown prices while a cap is active. Five missing tiers were supplemented with source-linked review averages or reported spending; Bar P.M.9 stays unpriced because external budgets conflict. The “Above 4.00” filter uses a strict greater-than cutoff.

Each Tokyo entry retains a branch-specific Tabelog ID, canonical listing URL and ranking-page evidence. Moved listings are flagged. Includes the food and drink venues in the ranking, including bakeries and sweets. Tokyo includes the shared clustered MapLibre map, populated from branch-specific coordinates on Tabelog venue pages. Filters update the pins; selecting a restaurant in the list focuses its pin, while tapping a pin preserves the map view. The map count reports located places within the current filter. Two locations use labeled public-address estimates; Google ratings have not been collected. Other cities retain their existing datasets and maps.

Tokyo gap corrections are recorded in `tokyo-data-corrections.json`, with source links and check timestamps. Existing Tabelog scores, review counts and restaurant inclusion are preserved. Google Maps links search by venue name and public street address; seven verified public map matches also include their Google place identifier. Public Google Maps click-through checks confirmed Shimbashi Hoshino and Kawamura. Rita has no verified Google profile and its search returns nearby places; approximate-location popups disclose this limitation.
