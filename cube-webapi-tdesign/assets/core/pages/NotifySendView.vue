<script setup lang="ts">
/**
 * NotifySendView —— 发布通知页骨架（H-06）。
 *
 * 定位：**骨架 + 显式降级**。实测（2026-12-12）本工程**没有** Notify 控制器
 * （`GET /api/Admin/Notify` → 404），告警由后端作业扫描数据源/作业/异常存量/接口后
 * 写入 `Sys_AlertLog`，前端只读。`api/notify.ts` 的 `NOTIFY_SEND_URL = null` 时不启用发送，
 * 页面只做两件事：
 *   1) 表单可编辑（category/title/content/url），让使用者看到目标能力形态；
 *   2) 发送按钮禁用 + 降级卡写清「端点不存在 + 怎么证实 + 证实后改哪里」。
 * 一旦后端补了发送动作并填入端点常量，本页**零改动**直接可用。
 *
 * 铁律：不编造端点。宁可按钮灰着，也不做一个点了必报错的假功能。
 */
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { MessagePlugin } from 'tdesign-vue-next';
import { NOTIFY_SEND_URL, sendNotification, type NotifySendPayload } from '@/api/notify';

const sending = ref(false);
const router = useRouter();

const form = reactive<NotifySendPayload>({
  category: '公告',
  title: '',
  content: '',
  url: '',
});

/** 端点已证实才可用；未证实时整页降级为「预览形态」 */
const endpointReady = computed(() => !!NOTIFY_SEND_URL);

const canSend = computed(() => endpointReady.value && !!form.title.trim() && !!form.content.trim());

async function onSend() {
  if (!canSend.value) return;
  sending.value = true;
  try {
    await sendNotification({
      category: form.category?.trim() || undefined,
      title: form.title.trim(),
      content: form.content,
      url: form.url?.trim() || undefined,
    });
    MessagePlugin.success('通知已发布');
    form.title = '';
    form.content = '';
    form.url = '';
  } catch (e: any) {
    MessagePlugin.error(e?.message || '发送失败');
  } finally {
    sending.value = false;
  }
}

function goCenter() {
  router.back();
}
</script>

<template>
  <div class="notify-send">
    <!-- 降级卡：端点未证实时置顶解释，而不是让用户点发送才报错 -->
    <t-alert
      v-if="!endpointReady"
      class="degrade"
      theme="warning"
      title="发送端点不存在，本页处于降级状态"
      message="本工程没有 Notify 控制器（实测 GET /api/Admin/Notify → 404），告警由后端作业扫描后写入 Sys_AlertLog，前端只读。后端补上发送动作后，把路径填入 src/api/notify.ts 的 NOTIFY_SEND_URL 常量即可启用，本页无需改代码。"
    />

    <t-card :title="'发布通知'" :bordered="false">
      <template #actions>
        <t-button variant="text" @click="goCenter">返回</t-button>
      </template>

      <t-form label-width="80px" :disabled="!endpointReady">
        <t-form-item label="分类" name="category">
          <t-input v-model="form.category" placeholder="如：公告 / 系统通知" :maxlength="20" />
        </t-form-item>
        <t-form-item label="标题" name="title">
          <t-input v-model="form.title" placeholder="通知标题" :maxlength="200" />
        </t-form-item>
        <t-form-item label="内容" name="content">
          <t-textarea v-model="form.content" :autosize="{ minRows: 6, maxRows: 14 }" placeholder="通知正文" />
        </t-form-item>
        <t-form-item label="跳转链接" name="url">
          <t-input v-model="form.url" placeholder="可选。点击通知跳转的地址" />
        </t-form-item>
        <t-form-item label-width="0">
          <t-space>
            <t-button theme="primary" :loading="sending" :disabled="!canSend" @click="onSend">发布</t-button>
            <t-tooltip v-if="!endpointReady" content="发送端点未证实（NOTIFY_SEND_URL = null）">
              <t-button variant="outline" disabled>为什么发布按钮是灰的？</t-button>
            </t-tooltip>
          </t-space>
        </t-form-item>
      </t-form>
    </t-card>
  </div>
</template>

<style scoped>
.notify-send { max-width: 720px; margin: 0 auto; }
.degrade { margin-bottom: 16px; }
</style>
