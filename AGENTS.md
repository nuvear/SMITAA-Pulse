# Maintaining SMITAA Pulse

Use nuvear/SMITAA-Pulse for version history. For each requested change:

1. Check GitHub main and the current Sites source before editing. Reconcile changes from both and preserve unrelated work. Keep the real project ID in the Sites checkout and the placeholder in GitHub.
2. Keep credentials, presenter email, survey responses and local database files out of source control. Add new migrations instead of editing deployed SQL.
3. Run the type check and production build. For survey changes, test the presenter and audience views against local data, including closed voting and results.
4. Commit related changes together with a descriptive message. Push without force, following the repository's branch rules. Verify the remote commit.
5. When publishing, use the existing Sites project, preserve its audience unless instructed otherwise, and verify deployment. Report the GitHub commit and deployment separately. If either step failed, state what remains.

The initial import corresponds to Sites source f6ab419c11e180d061baaf42c5db5d6ef6659138, with the project identifier replaced and documentation updated.
