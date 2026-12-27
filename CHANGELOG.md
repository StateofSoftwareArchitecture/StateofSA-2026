# Changelog

All notable changes to this project are documented here.

## [Unreleased]

### 🚀 Features

- *(analytics)* Add consent-gated Google Tag Manager (#71)
- *(i18n)* Add locale selection and translations (#94)
- *(team)* Render bios as markdown
- *(markdown)* Add markdown adapter
- *(survey)* Show question language notice
- *(i18n)* Add English survey notice
- *(i18n)* Add Spanish survey notice
- *(i18n)* Add Portuguese survey notice
- *(i18n)* Add Ukrainian survey notice
- Customize category skipping and familiarity guidance

### 🐛 Bug Fixes

- Explain numeric range validation failures (#74)
- Harden Sentry-reported production failures (#86)
- *(survey)* Submit categories through the form
- *(auth)* Read demo auth at runtime
- *(auth)* Allow local container demo auth
- *(survey)* Keep language notice above questions
- *(survey)* Show notice in admin preview
- *(auth)* Allow explicitly local containers
- *(auth)* Return demo users to requested page
- *(auth)* Short-circuit disabled demo requests
- Use category metadata for survey skipping
- Clarify category skip controls
- Align radio option detail behavior
- Use only demo auth flag
- *(sentry)* Label staging events

### 📚 Documentation

- Document production operations and Sentry setup (#59)
- *(auth)* Document container demo auth
- *(team)* Describe markdown bio syntax
- Simplify local demo auth setup

### 🎨 Styling

- *(about)* Remove unused selector

### 🧪 Testing

- *(survey)* Cover keyboard submit and scroll behavior
- *(team)* Cover markdown bio links
- *(auth)* Cover container demo requests
- *(markdown)* Cover adapter output
- *(survey)* Cover notice above questions
- *(survey)* Cover admin preview notice
- *(auth)* Cover Podman demo access
- *(auth)* Preserve demo return path
- *(i18n)* Verify survey notices
- *(auth)* Reject production demo auth
- *(e2e)* Cover browser page navigation
- *(e2e)* Seed browser test database
- *(e2e)* Configure Playwright

### ⚙️ Maintenance

- *(deps)* Add markdown-it
- *(deps)* Lock markdown-it
- *(local)* Expose MongoDB for dev auth
- *(container)* Enable local demo auth
- Replace deprecated json helper
- *(test)* Add Playwright script
- *(test)* Lock Playwright dependency
- Run browser tests with MongoDB
