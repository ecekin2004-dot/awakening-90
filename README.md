# Awakening 90

A 90-day training and food plan built from your own answers. Free, no account, no ads, works offline.

## Put it on your iPhone
1. Open the app's link in Safari.
2. Tap Share, then **Add to Home Screen**, then **Add**.
3. Open **Awakening** from your Home Screen and answer the questions there. (Safari and the Home Screen app keep separate data.)

On Android, open the link in Chrome and choose **Install app** or **Add to Home screen**.

## Your data
Everything you type, and every photo, stays on your phone. There is no server and nobody else can see it. That also means there is no copy: deleting the app deletes your data. Use **You > Save a backup** now and then, and before you change phones.

## Calories
Type what you ate and the app looks it up in its own list. If it does not know a food, it asks you for the number and remembers it. Everything in the list is an estimate for a typical portion. This is not medical advice.

## For whoever runs this copy
- Turn it on: make the repository public, then **Settings > Pages > Deploy from a branch > main > / (root)**.
- Updates: push to `main`. Phones get the new version the next time the app is opened online. Saved data is not touched.
- Foods live in `tools/*.txt`. Rebuild `foods.js` with `node tools/build-foods.js <usda-foods.csv>`; never edit it by hand.
- Tests: `node tests/engine.test.js` and `node tests/food.test.js`.
- New files must be added to the list in `sw.js` to work offline.

## Credits
Food values for basic ingredients come from USDA FoodData Central. Fonts are under the SIL Open Font License (`fonts/LICENSE.txt`). Restaurant names belong to their owners, who have nothing to do with this app.
