<script lang="ts">
	import type { TeamMember } from '../team';

	let { member }: { member: TeamMember } = $props();
	const initials = $derived(member.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase());
</script>

<article class="member-card">
	<div class="member-avatar" aria-hidden="true">{initials}</div>
	<h3>{member.name}</h3>
	<p>{member.bio || 'No bio has been added yet.'}</p>
</article>

<style>
	.member-card {
		background: var(--primary);
		border: 1px solid var(--line);
		padding: 32px;
		min-height: 260px;
	}

	.member-avatar {
		display: grid;
		place-items: center;
		width: 72px;
		height: 72px;
		margin-bottom: 42px;
		border: 1px solid var(--accent);
		border-radius: 50%;
		color: var(--tertiary);
		font-size: 20px;
		font-weight: 700;
		letter-spacing: 0.08em;
	}

	.member-card h3 {
		margin: 8px 0 14px;
		color: var(--white);
		font-size: 28px;
	}

	.member-card p {
		margin: 0;
	}
</style>
