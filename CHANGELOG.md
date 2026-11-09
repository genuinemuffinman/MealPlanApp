# Changelog

## Unreleased

- Added persistent manual grocery items with optional quantity, unit, store, and note fields.
- Added purchased checkboxes for generated and manual grocery items; purchased rows remain visible until explicit regeneration, which removes purchased manual rows, clears generated purchased state, and preserves unchecked manual items.
- Added System, Light, and Dark display modes with reload persistence and system-preference support.
- Kept grocery data offline: live price, inventory, and retailer integrations are not implemented. Future price-check adapters can consume manual item name, quantity, unit, store, and note.