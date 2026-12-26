# Contributing

Open an issue with the current version, expected and actual findings, and the smallest fictional CSV or page that reproduces the issue. Keep customer names, real numbers, tokens, addresses and internal URLs out of GitHub. Report sensitive issues privately to the maintainer.

For a change, fork the project, create a branch and run the README setup. Add a regression test in audit.test.js. Edit engine.js for rules, ui.js or shell.html for browser changes and cli.js for terminal output. Rebuild the HTML, run tests and include the updated bundle. Describe the change and possible false positives in the pull request.

Maintainers should reproduce reports with synthetic fixtures, check the results in both interfaces, review CI, and document user-visible changes with each tagged release. Do not commit private exports or reports.

Potential contributions include fixtures for multilingual street names, more schema subtypes and toll-free number handling.
