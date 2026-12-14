# Packages preview → React converter (14/12/2026)

Turns the approved previews `packages-admin-v5.html` (18 screens) and `packages-client-v5.html` (11 screens) into React:
`artifacts/traclytag/src/pages/pkg/` (one JSX file per screen, scoped CSS, the preview's click behaviour).

Run from this folder: `python3 gen.py && python3 beh.py`. Owner rule: no "i" tooltips; the description shows under the title.
Once a screen is wired to real data in the backend phase, edit its React file directly and stop regenerating it.
