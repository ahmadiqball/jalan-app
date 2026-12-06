<script setup lang="ts">
// old address: the editor moved to /admin/kurasi/<id>, named like the public page
definePageMeta({ redirect: (to) => ({ path: `/admin/kurasi/${to.params.id}`, query: to.query }) })
</script>

<template>
  <div />
</template>
