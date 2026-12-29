<script lang="ts">
	import { onMount } from 'svelte';
	import { BookOpenCheck, ChartColumn, LayoutDashboard, ListChecks, ShieldCheck, Users, UsersRound, X } from '@lucide/svelte';
	import type { PageProps } from './$types';
	import BusyIcon from '../../../lib/components/BusyIcon.svelte';
	import TeamMemberCard from '../../../lib/components/TeamMemberCard.svelte';
	import TeamMemberForm from '../../../lib/components/TeamMemberForm.svelte';
	import { fetchAvailableAdministrators, fetchTeamMembers } from '../../../lib/team-client';
	import type { TeamMember, TeamMemberInput } from '../../../lib/team';
	import { getLocaleContext } from '../../../lib/locales/context.svelte';
	import { translationsFor } from '../../../lib/locales';

	let { data }: PageProps = $props();
	const localeContext = getLocaleContext() ?? { locale: 'en' as const, setLocale: () => {} };
	const t = $derived(translationsFor(localeContext.locale).pageUi.team);
	let members = $state<TeamMember[]>([]);
	let administrators = $state<Array<{ id: string; name: string; email: string }>>([]);
	let loading = $state(true);
	let error = $state('');
	let editing = $state<TeamMember | undefined>();
	let formOpen = $state(false);
	let saving = $state(false);
	let removingId = $state('');

	onMount(loadMembers);

	async function loadMembers() {
		loading = true;
		error = '';
		try {
			[members, administrators] = await Promise.all([fetchTeamMembers(), fetchAvailableAdministrators()]);
		} catch {
			error = t.unableLoad;
		} finally {
			loading = false;
		}
	}

	async function saveMember(input: TeamMemberInput) {
		saving = true;
		error = '';
		try {
			const response = await fetch(editing ? `/api/team/${editing.id}` : '/api/team', {
				method: editing ? 'PUT' : 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(input)
			});
			if (!response.ok) throw new Error(t.unableSave);
			formOpen = false;
			editing = undefined;
			await loadMembers();
		} catch {
			error = t.unableSave;
		} finally {
			saving = false;
		}
	}

	async function removeMember(member: TeamMember) {
		if (removingId || !window.confirm(t.removeConfirm.replace('{name}', member.name))) return;
		removingId = member.id;
		error = '';
		try {
			const response = await fetch(`/api/team/${member.id}`, { method: 'DELETE' });
			if (!response.ok) {
				error = t.unableRemove;
				return;
			}
			await loadMembers();
		} catch {
			error = t.unableRemove;
		} finally {
			removingId = '';
		}
	}
</script>

<svelte:head>
	<title>{t.pageTitle}</title>
	<meta name="description" content={t.pageDescription} />
</svelte:head>

<div class="admin-workspace team-admin">
	<aside class="admin-sidebar" aria-label="Administration">
		<a class="admin-brand" href="/">
			<span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i></span>
			<span>STATE OF<br /><strong>SOFTWARE ARCHITECTURE</strong></span>
		</a>
		<p class="sidebar-label">{t.administration}</p>
		<nav class="admin-nav" aria-label={t.administration}>
			<a href="/admin"><LayoutDashboard size={17} aria-hidden="true" /><span>{t.nav.overview}</span></a>
			<a href="/admin"><Users size={17} aria-hidden="true" /><span>{t.nav.users}</span></a>
			<a href="/admin"><ListChecks size={17} aria-hidden="true" /><span>{t.nav.questions}</span></a>
			<a href="/admin"><BookOpenCheck size={17} aria-hidden="true" /><span>{t.nav.answers}</span></a>
			<a href="/admin"><ChartColumn size={17} aria-hidden="true" /><span>{t.nav.results}</span></a>
			<a class="active" href="/admin/team" aria-current="page"><UsersRound size={17} aria-hidden="true" /><span>{t.nav.members}</span></a>
		</nav>
		<div class="sidebar-bottom">
			<div class="admin-identity"><span class="identity-mark"><ShieldCheck size={16} aria-hidden="true" /></span><span><strong>{data.user?.name ?? t.administrator}</strong><small>{data.user?.email ?? ''}</small></span></div>
			<a class="return-link" href="/">← {t.publicWebsite}</a>
		</div>
	</aside>

	<div class="admin-main">
		<header class="admin-topbar">
			<div class="breadcrumb"><span>{t.administration}</span><span aria-hidden="true">/</span><strong>{t.breadcrumbMembers}</strong></div>
			<div class="topbar-actions"><span class="save-state">{t.databaseConnected}</span><a class="return-link" href="/about#team">{t.viewPublicTeam} →</a></div>
		</header>

		<section class="admin-content">
			<div class="page-heading">
				<div><p class="eyebrow">{t.pageEyebrow}</p><h1>{t.pageHeading}</h1><p>{t.pageDescriptionText}</p></div>
				<div class="page-heading-actions"><button class="action-button primary-action" type="button" onclick={() => { editing = undefined; formOpen = true; }}>{t.addMember}</button></div>
			</div>

			{#if error}<div class="feedback-banner" role="alert">{error}</div>{/if}
			{#if formOpen}
				<section class="panel editor-panel" aria-labelledby="editor-title">
					<div class="panel-heading"><div><p class="eyebrow">{t.memberRecord}</p><h2 id="editor-title">{editing ? t.editMember : t.addMemberHeading}</h2></div></div>
					{#key editing?.id ?? 'new'}
						<TeamMemberForm member={editing} {administrators} {saving} onsubmit={saveMember} oncancel={() => { formOpen = false; editing = undefined; }} />
					{/key}
					{#if saving}<p role="status" class="save-state">{t.savingToDatabase}</p>{/if}
				</section>
			{/if}

			<section class="panel data-panel" aria-labelledby="member-list-title">
				<div class="table-toolbar"><div><p class="eyebrow">{t.publicContent}</p><h2 id="member-list-title">{t.publishedMembers}</h2></div><span class="record-count">{t.memberCount.replace('{count}', String(members.length))}</span></div>
				{#if loading}
					<div class="empty-state"><p>{t.loading}</p></div>
				{:else if members.length === 0}
					<div class="empty-state"><p>{t.empty}</p></div>
				{:else}
					<div class="member-grid">
						{#each members as member (member.id)}
							<div class="member-entry"><TeamMemberCard {member} /><div class="entry-actions">{#if member.isAdministrator}<span class="protected-label">{t.administratorAccount}</span>{/if}<button class="action-button secondary-action" type="button" disabled={Boolean(removingId) || saving} onclick={() => { editing = member; formOpen = true; }}>{t.editAction}</button><button class="action-button danger-action" type="button" disabled={Boolean(removingId) || saving} aria-busy={removingId === member.id} onclick={() => removeMember(member)}><BusyIcon busy={removingId === member.id} icon={X} />{removingId === member.id ? t.removing : t.removeAction}</button></div></div>
						{/each}
					</div>
				{/if}
			</section>
		</section>
	</div>
</div>

<style>
	.admin-workspace { min-height:82vh; display:grid; grid-template-columns:244px minmax(0,1fr); background:#0b0c10; color:#c5c6c7; }
	.admin-sidebar { display:flex; flex-direction:column; padding:24px 16px 18px; border-right:1px solid rgba(197,198,199,.15); background:#11171d; }
	.admin-brand { display:flex; align-items:center; gap:10px; padding:8px 10px 24px; color:#c5c6c7; font-size:9px; line-height:1.3; letter-spacing:.1em; }.admin-brand strong { color:#fff; font-size:10px; }
	.brand-mark { display:grid; grid-template-columns:repeat(3,6px); gap:3px; height:22px; align-items:end; }.brand-mark i { width:6px; background:#66fcf1; }.brand-mark i:nth-child(1){height:12px}.brand-mark i:nth-child(2){height:22px}.brand-mark i:nth-child(3){height:16px}
	.sidebar-label { margin:18px 10px 8px; color:#78858b; font-size:9px; text-transform:uppercase; letter-spacing:.16em; font-weight:800; }.admin-nav { display:grid; gap:4px; }.admin-nav a { display:flex; align-items:center; gap:12px; width:100%; min-height:42px; padding:0 12px; border:1px solid transparent; color:#aeb7ba; text-align:left; font-size:12px; }.admin-nav a:hover { color:#fff; background:rgba(197,198,199,.05); }.admin-nav a.active { background:rgba(102,252,241,.08); color:#66fcf1; border-color:rgba(102,252,241,.17); }
	.sidebar-bottom { margin-top:auto; padding-top:24px; }.admin-identity { display:flex; align-items:center; gap:10px; border-top:1px solid rgba(197,198,199,.12); padding:16px 5px; }.identity-mark { width:30px; height:30px; display:grid; place-items:center; border:1px solid rgba(102,252,241,.3); color:#66fcf1; }.admin-identity strong,.admin-identity small { display:block; }.admin-identity strong { color:#fff; font-size:10px; }.admin-identity small { font-size:9px; }.return-link { color:#9ea9ad; font-size:10px; }.return-link:hover { color:#66fcf1; }
	.admin-main { min-width:0; }.admin-topbar { height:62px; display:flex; align-items:center; justify-content:space-between; padding:0 34px; border-bottom:1px solid rgba(197,198,199,.13); }.breadcrumb { display:flex; gap:10px; align-items:center; font-size:11px; color:#869196; }.breadcrumb strong { color:#fff; }.topbar-actions { display:flex; align-items:center; gap:16px; }.save-state { color:#7f8e93; font-size:10px; }
	.admin-content { max-width:1540px; margin:0 auto; padding:34px clamp(20px,3vw,48px) 72px; }.page-heading { display:flex; align-items:end; justify-content:space-between; gap:20px; margin-bottom:28px; }.page-heading h1 { margin:8px 0 7px; color:#fff; font-size:32px; line-height:1.1; }.page-heading p:last-child { margin:0; font-size:12px; color:#aeb7ba; }.page-heading-actions { display:flex; gap:8px; }.eyebrow { color:#66fcf1; text-transform:uppercase; letter-spacing:.15em; font-size:9px; font-weight:800; margin:0; }
	.action-button { min-height:36px; display:inline-flex; justify-content:center; align-items:center; gap:8px; padding:0 12px; font-size:10px; font-weight:800; border:1px solid transparent; cursor:pointer; }.action-button:disabled { opacity:.5; cursor:not-allowed; }.action-button[aria-busy='true']:disabled { opacity:.85; cursor:progress; }.primary-action { color:#0b0c10; background:#66fcf1; }.secondary-action { color:#c5c6c7; background:transparent; border-color:rgba(197,198,199,.24); }.secondary-action:hover { border-color:#66fcf1; color:#66fcf1; }.danger-action { color:#e1a89b; background:transparent; border-color:rgba(225,168,155,.3); }.danger-action:hover { border-color:#e1a89b; }
	.feedback-banner { padding:12px 14px; margin-bottom:18px; border:1px solid rgba(240,183,167,.24); background:rgba(240,183,167,.06); color:#e7c2b8; font-size:11px; }.panel { background:#11171d; border:1px solid rgba(197,198,199,.13); padding:20px; }.editor-panel { max-width:720px; margin-bottom:14px; }.panel-heading { display:flex; justify-content:space-between; align-items:center; margin-bottom:18px; }.panel-heading h2 { color:#fff; font-size:16px; margin:7px 0 0; }.data-panel { padding:0; }.table-toolbar { display:flex; justify-content:space-between; align-items:center; padding:16px 20px; border-bottom:1px solid rgba(197,198,199,.13); }.table-toolbar h2 { color:#fff; font-size:16px; margin:7px 0 0; }.record-count { color:#849197; font-size:10px; }.empty-state { min-height:170px; display:grid; place-items:center; color:#8d999e; font-size:11px; }
	.member-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px; padding:20px; }.member-entry { display:grid; gap:8px; }.member-entry :global(.member-card) { background:#151d24; border-color:rgba(197,198,199,.16); min-height:220px; }.entry-actions { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }.protected-label { margin-right:auto; color:#66fcf1; font-size:9px; text-transform:uppercase; letter-spacing:.08em; }
	:global(.team-admin :focus-visible) { outline:2px solid #66fcf1; outline-offset:2px; }
	@media (max-width:760px) { .admin-workspace { display:block; }.admin-sidebar { padding:12px 14px; border-right:0; border-bottom:1px solid rgba(197,198,199,.15); }.admin-brand { padding:4px 2px 12px; }.sidebar-label,.sidebar-bottom { display:none; }.admin-nav { display:flex; gap:4px; overflow-x:auto; }.admin-nav a { width:auto; flex:none; padding:0 10px; font-size:9px; }.admin-topbar { height:52px; padding:0 16px; }.admin-content { padding:25px 16px 50px; }.page-heading { align-items:flex-start; flex-direction:column; }.page-heading-actions { width:100%; }.page-heading-actions .action-button { flex:1; }.topbar-actions .save-state { display:none; } }
</style>
