# Village data and sample content

## OpenStreetMap extract

From the project root, run:

```sh
npm run fetch:osm
```

The script queries Overpass for features within 800 metres of `25.7214977, 83.98780435`, deduplicates OSM elements, converts their coordinates to local metres, and writes `public/data/village.json`. It prints counts for buildings, roads, water, farmland, trees, and named places. Named features are also counted under places.

Coordinates use `x` east and `z` south, with the supplied centre as `(0, 0)`. Approximate conversion is `x = (longitude − centre longitude) × 111,320 × cos(centre latitude)` and `z = (centre latitude − latitude) × 110,540`.

If the Overpass request fails, the checked-in file stays at `status: "not-fetched"` and uses `null` counts. That means no extract has been retrieved; it does not mean the area has zero features.

## Replace sample places and illustrations

`public/data/custom.json` contains the sample map layout, story cards, a building list, and illustrative home-cluster settings. Sample map geometry and stories are marked `sample: true`. School and temple story records have no coordinates until you provide or fetch a verified location.

- Edit `items` to change a marker's bilingual `name`, local metre `x` and `z`, `photo`, and bilingual `story`. School and temple items intentionally omit `x` and `z`; add those only after verifying a position.
- Put a real photo in `public/images/` and use a root-relative path such as `/images/school-yard.jpg`.
- Edit `sceneFeatures` to change the sample road, fields, and trees. They also use local metres.
- Set `sample` to `false` after replacing sample content with verified local content.
- Add or move buildings in `buildings` with a record such as `{ "id": "school-east", "kind": "school", "x": 120, "z": -60, "width": 46, "depth": 28, "rotation": 0, "sample": true }`. Supported kinds are `school`, `temple`, `mosque`, `worship`, and `house`. For a house, `roof` can be `tile` or `flat`, and `courtyard` can be true or false.
- `illustrativeClusters` requests 8–15 illustrative houses around each mapped school or temple when there are no nearby OSM house footprints. Clusters are not placed until a school or temple anchor has a known location, and the generated houses avoid mapped roads and water.

The bundled SVG illustrations are placeholders, not village photographs. `people.json` contains the two leadership-card placeholders; `contact.json` contains the contact placeholders and OpenStreetMap link. No Google Earth or Google Maps imagery is used.

## Edit the camera tour

In development, Theatre Studio is loaded and the **Save tour state** button downloads Theatre's project state as `tour-state.json`. Copy that downloaded file over `public/data/tour-state.json` to use it in production. The tour has one `Village tour` sequence; its `Tour Camera` position and target keyframes drive the camera.
