export async function saveDraftBeforePreview(saveDraft: () => Promise<boolean>, navigate: () => void): Promise<boolean> {
	if (!(await saveDraft())) return false;
	navigate();
	return true;
}
