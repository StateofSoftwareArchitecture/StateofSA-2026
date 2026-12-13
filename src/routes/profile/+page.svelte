<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Your profile — State of Software Architecture</title>
	<meta name="description" content="Review your account and completed survey submissions." />
</svelte:head>

<section class="profile-page">
	<div class="profile-heading">
		<p class="eyebrow">Participant account</p>
		<h1>Your profile</h1>
		<p>Manage your account and review your completed surveys.</p>
	</div>

	<section class="profile-card" aria-labelledby="account-details">
		<h2 id="account-details">Account details</h2>
		<dl class="account-details">
			<div><dt>ID</dt><dd>{data.user.id}</dd></div>
			<div><dt>Name (This will never be stored with your responses)</dt><dd>{data.user.name}</dd></div>
			<div><dt>Email</dt><dd>{data.user.email}</dd></div>
		</dl>
	</section>

	<section class="profile-card" aria-labelledby="survey-history">
		<h2 id="survey-history">Completed surveys</h2>
		{#if data.submissions.length}
			<ul class="submission-list">
				{#each data.submissions as submission (submission.id)}
					<li>
						<div>
							<h3>{submission.surveyTitle}</h3>
							<p><time datetime={submission.submittedAt}>{new Date(submission.submittedAt).toLocaleDateString()}</time> · {submission.responseCount} responses</p>
						</div>
						<a class="text-link" href={`/profile/results/${encodeURIComponent(submission.id)}`}>View my results <span aria-hidden="true">→</span></a>
					</li>
				{/each}
			</ul>
		{:else}
			<p>You have not completed a survey yet.</p>
		{/if}
	</section>

	<section class="profile-card" aria-labelledby="notification-preferences">
		<h2 id="notification-preferences">Email notifications</h2>
		<p>OAuth email verification does not subscribe you to messages. Choose whether to receive a notice when a survey opens.</p>
		<form method="POST" action="?/notifications">
			<label class="confirm-delete">
				<input type="checkbox" name="notificationOptIn" checked={data.notificationOptIn} />
				Email me about newly published surveys
			</label>
			<button class="button secondary" type="submit">Save notification preference</button>
		</form>
		{#if form?.notificationSaved}<p role="status">Notification preference saved.</p>{/if}
	</section>

	<section class="profile-card delete-profile-card" aria-labelledby="delete-profile">
		<h2 id="delete-profile">Delete profile permanently</h2>
		<p>Deleting your profile removes your account, sign-in identities, and active sessions. Completed survey responses are retained without a link to your profile.</p>
		{#if form?.deleteError}
			<p class="form-error" role="alert">{form.deleteError}</p>
		{/if}
		<form method="POST" action="?/delete">
			<label class="confirm-delete"><input type="checkbox" name="confirm" value="delete" required /> I understand this action cannot be undone.</label>
			<button class="button danger-button" type="submit">Delete my profile</button>
		</form>
	</section>
</section>
