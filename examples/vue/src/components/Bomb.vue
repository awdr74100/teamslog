<script setup lang="ts">
// Throws during setup so the plugin's app.config.errorHandler reports it automatically.
const props = defineProps<{ explode: boolean }>();

if (props.explode) {
  throw new Error('Component setup threw on purpose (caught by the teams-logger errorHandler)');
}
</script>

<template>
  <span class="bomb">💣 component mounted without exploding</span>
</template>

<style scoped>
.bomb {
  font-size: 0.85rem;
  color: #6b7280;
}
</style>
