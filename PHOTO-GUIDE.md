# SIUMI REST photo guide

Hotel photos are stored in `apps/web/public/photos/` as optimized WebP files. The website can use them by their root-relative paths, for example `/photos/room-brown-suite.webp`.

## Current placement

- Room previews: brown suite, blue wood bed, and patterned bed.
- Dining feature: the shared dining area (the supplied photo includes the SIUMI REST mark).
- Gallery: bedrooms, a window seating area, the dining area, a bathroom, and wardrobe detail.
- Bathrooms are shown only in the gallery; no photo is used to imply a room category or amenity that the hotel has not confirmed.

## Adding photos in Admin

1. Open `/admin` and sign in with an account created by the site owner.
2. In **Gallery**, choose **Add image** and enter a local path such as `/photos/room-brown-detail.webp` (or an HTTPS image URL), alt text, category, and optional caption.
3. The item is saved as a draft. Check it, then choose **Publish** to show it on the public gallery. Choose **Unpublish** to hide it.
4. In **Rooms**, choose **Add room** and enter one or more photo paths in the photo field, separated by commas. The first photo is used on the public room card.

The admin currently stores image paths and metadata; it does not upload image files from a computer. To add another file, place its optimized web image in `apps/web/public/photos/`, then use its `/photos/...` path in Admin. Gallery edits and room image management require the configured database.

## Photo inventory

- `room-brown-suite.webp`, `room-brown-detail.webp`, `room-wardrobe.webp`
- `room-red-headboard.webp`, `room-red-bed.webp`, `room-patterned-bed.webp`
- `room-blue-bed.webp`, `room-blue-wood-bed.webp`
- `room-sitting-area.webp`, `room-window-seating.webp`
- `room-bathroom-green.webp`, `room-bathroom-cream.webp`, `bathroom-neutral.webp`
- `dining-area.webp`
