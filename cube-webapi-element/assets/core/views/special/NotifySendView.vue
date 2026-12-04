<script setup lang="ts">
/**
 * NotifySendView —— 发布通知页（H-06）。
 *
 * 定位：**骨架 + 显式降级**。MVC 版魔方有「发布通知」，但 WebApi 部署上对应的
 * 发送端点未证实 —— `api/notify.ts` 的 `NOTIFY_SEND_URL = null` 时不启用发送，
 * 页面只做两件事：
 *   1) 表单可编辑（category/title/content/url），让使用者看到目标能力形态；
 *   2) 发送按钮禁用 + 降级卡写清「端点未证实 + 怎么证实 + 证实后改哪里」。
 * 一旦填入端点常量，本页**零改动**直接可用（sendNotification 自动启用）。
 *
 * 铁律：不编造端点。宁可按钮灰着，也不做一个点了必报错的假功能。
 */
import { computed, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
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
    ElMessage.success('通知已发布');
    form.title = '';
    form.content = '';
    form.url = '';
  } catch (e: any) {
    ElMessage.error(e?.message || '发送失败');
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
    <el-alert
      v-if="!endpointReady"
      class="degrade"
      type="warning"
      :closable="false"
      title="发送端点未证实，本页处于降级状态"
      description="MVC 版魔方的「发布通知」在 WebApi 部署上暂无可假设的发送端点。请以 GET /Cube/Apis 实测输出确认端点路径，填入 src/api/notify.ts 的 NOTIFY_SEND_URL 常量 —— 本页即自动启用，无需改代码。"
      show-icon
    />

    <el-card header="发布通知" shadow="never">
      <template #header>
        <div class="ns-header">
          <span>发布通知</span>
          <el-button text @click="goCenter">返回</el-button>
        </div>
      </template>

      <el-form label-width="80px" :disabled="!endpointReady">
        <el-form-item label="分类">
          <el-input v-model="form.category" placeholder="如：公告 / 系统通知" :maxlength="20" />
        </el-form-item>
        <el-form-item label="标题">
          <el-input v-model="form.title" placeholder="通知标题" :maxlength="200" />
        </el-form-item>
        <el-form-item label="内容">
          <el-input v-model="form.content" type="textarea" :rows="6" :autosize="{ minRows: 6, maxRows: 14 }" placeholder="通知正文" />
        </el-form-item>
        <el-form-item label="跳转链接">
          <el-input v-model="form.url" placeholder="可选。点击通知跳转的地址" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="sending" :disabled="!canSend" @click="onSend">发布</el-button>
          <el-tooltip v-if="!endpointReady" content="发送端点未证实（NOTIFY_SEND_URL = null）">
            <el-button plain disabled style="margin-left: 12px">为什么发布按钮是灰的？</el-button>
          </el-tooltip>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<style scoped>
.notify-send {
  max-width: 720px;
  margin: 0 auto;
}
.degrade {
  margin-bottom: 16px;
}
.ns-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
</style>
