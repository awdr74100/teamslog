<script setup lang="ts">
// Throws during setup so the plugin's app.config.errorHandler reports it automatically.
const props = defineProps<{ explode: boolean }>();

if (props.explode) {
  throw new Error('Component setup threw on purpose (caught by the teams-logger errorHandler)');
}
</script>

<template>
  <span class="text-sm text-gray-500">💣 component mounted without exploding</span>
</template>
