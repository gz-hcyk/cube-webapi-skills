<template>
  <!-- 全屏 404：地址不在任何已注册路由时（SPA 兜底）。与布局内 403/404 分开——
       此时没有侧栏上下文可保，全屏页更诚实。 -->
  <ErrorView code="404" />
</template>

<script setup lang="ts">
import ErrorView from '@/views/ErrorView.vue';
</script>
