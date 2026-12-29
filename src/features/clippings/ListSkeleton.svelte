<script lang="ts">
  const rows = [0, 1, 2, 3];
</script>

<div class="flex flex-col gap-[var(--list-gap)]" aria-hidden="true" data-list-skeleton>
  {#each rows as row (row)}
    <div class="rounded-2xl border border-line bg-surface-raised p-[var(--card-padding)]">
      <div class="h-4 w-11/12 rounded bg-surface-hover"></div>
      <div class="mt-2 h-4 w-3/5 rounded bg-surface-hover"></div>
      <div class="mt-[var(--card-section-gap)] h-3 w-1/3 rounded bg-surface-hover"></div>
      <div class="mt-2.5 flex gap-1.5">
        <span class="h-4 w-16 rounded-full bg-surface-hover"></span>
        <span class="h-4 w-20 rounded-full bg-surface-hover"></span>
      </div>
    </div>
  {/each}
</div>
