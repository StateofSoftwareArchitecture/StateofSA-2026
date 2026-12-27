# Team Members CRUD Design

[Documentation index](README.md) · [Team member and administrator flow](TEAM_MEMBER_ADMIN_FLOW.md)

- Store `{ id, name, bio }` documents in MongoDB collection `teamMembers`.
- Expose public `GET /api/team`; expose admin-only `POST /api/team`, `PUT /api/team/:id`, and `DELETE /api/team/:id`.
- Seed three fictional text-only members when the collection is empty for local verification.
- Render the public page from fetched API data, with loading/error/empty states.
- Keep `TeamMemberCard` and admin form/list components dumb: data and callbacks arrive through props; no database or fetch logic in components.
- Add an admin-only `/admin/team` page that uses the API for CRUD.
- Use responsive `repeat(auto-fit, minmax(...))` grids so list size changes do not break layout.
- Add route/service tests and Svelte component tests with injected props.
