<template>
  <p>{{ label }}</p>
</template>

<script setup lang="ts" generic="T extends string">
function label(x: number, y?: T) {
  if (x > 1) { return y ?? "a" }
  if (x > 2) { return "b" }
  return x ? "c" : "d"
}
</script>
