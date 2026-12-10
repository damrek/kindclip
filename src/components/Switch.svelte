<script lang="ts">
  import type { Snippet } from "svelte";

  interface Props {
    checked: boolean;
    label: string;
    onchange: (next: boolean) => void;
    disabled?: boolean;
    class?: string;
    children?: Snippet;
  }

  let {
    checked,
    label,
    onchange,
    disabled = false,
    class: className = "",
    children,
  }: Props = $props();
</script>

<label class={className}>
  <input
    type="checkbox"
    role="switch"
    class="peer sr-only"
    aria-checked={checked}
    aria-label={label}
    {checked}
    {disabled}
    onchange={(event) => onchange(event.currentTarget.checked)}
  />
  {@render children?.()}
  <span
    aria-hidden="true"
    class="relative h-5 w-9 shrink-0 rounded-full border transition peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 ring-offset-surface {checked
      ? 'border-accent bg-accent'
      : 'border-line-strong bg-surface-active'} {disabled ? 'opacity-50' : ''}"
  >
    <span
      class="absolute top-0.5 left-0.5 size-3.5 rounded-full transition {checked
        ? 'translate-x-4 bg-inverse-fg'
        : 'bg-fg-subtle'}"
    ></span>
  </span>
</label>
