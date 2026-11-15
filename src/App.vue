<script setup lang="ts">
import { onMounted } from 'vue'
import {
  NConfigProvider,
  NDialogProvider,
  NMessageProvider,
  dateZhCN,
  zhCN,
  type GlobalThemeOverrides
} from 'naive-ui'
import { useLibraryStore } from '@/stores/library'

const libraryStore = useLibraryStore()

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#2f5d50',
    primaryColorHover: '#3b6f60',
    primaryColorPressed: '#23483e',
    primaryColorSuppl: '#3b6f60',
    infoColor: '#2f5d50',
    successColor: '#2f6b4f',
    warningColor: '#8f6428',
    errorColor: '#a8443c',
    textColorBase: '#211f1c',
    textColor1: '#211f1c',
    textColor2: '#45423c',
    textColor3: '#7b776d',
    bodyColor: '#f5f4ef',
    cardColor: '#fffefb',
    modalColor: '#fffefb',
    popoverColor: '#fffefb',
    borderColor: '#e4e0d6',
    dividerColor: '#ece8df',
    borderRadius: '8px',
    borderRadiusSmall: '6px',
    fontFamily:
      "'Geist', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', system-ui, sans-serif",
    fontSize: '14px'
  },
  Button: {
    borderRadiusMedium: '8px',
    borderRadiusSmall: '7px',
    heightMedium: '36px',
    heightSmall: '30px',
    fontWeight: '500'
  },
  Input: {
    borderRadius: '8px'
  },
  Card: {
    borderRadius: '14px'
  },
  Modal: {
    borderRadius: '16px'
  },
  Tag: {
    borderRadius: '6px'
  },
  Menu: {
    itemBorderRadius: '8px',
    itemHeight: '38px'
  }
}

onMounted(() => {
  void libraryStore.ensure()
})
</script>

<template>
  <n-config-provider :locale="zhCN" :date-locale="dateZhCN" :theme-overrides="themeOverrides">
    <n-message-provider>
      <n-dialog-provider>
        <router-view />
      </n-dialog-provider>
    </n-message-provider>
  </n-config-provider>
</template>
