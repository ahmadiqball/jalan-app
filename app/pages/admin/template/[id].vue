<script setup lang="ts">
// old address: the editor moved to /admin/rute/<id>, named like the public page
definePageMeta({ redirect: (to) => ({ path: `/admin/rute/${to.params.id}`, query: to.query }) })
</script>

<template>
  <div />
</template>
