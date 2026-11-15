import { createApp } from 'vue'
import { createPinia } from 'pinia'
import {
  NAlert,
  NAvatar,
  NBadge,
  NBreadcrumb,
  NButton,
  NCard,
  NCheckbox,
  NDatePicker,
  NDialogProvider,
  NDivider,
  NDrawer,
  NDrawerContent,
  NDropdown,
  NEmpty,
  NForm,
  NFormItem,
  NImage,
  NImageGroup,
  NInput,
  NInputNumber,
  NMenu,
  NMessageProvider,
  NModal,
  NPagination,
  NPopconfirm,
  NPopover,
  NProgress,
  NRadio,
  NRadioButton,
  NRadioGroup,
  NScrollbar,
  NSelect,
  NSkeleton,
  NSpin,
  NSwitch,
  NTabPane,
  NTabs,
  NTag,
  NTooltip,
  NUpload
} from 'naive-ui'

import App from './App.vue'
import router from './router'
import { setupRouterGuards } from './router/guards'
import { setAuthFailedHandler, setTokenProvider } from './utils/request'
import { piniaTokenProvider } from './utils/token-provider'
import { useUserStore } from './stores/user'
import './style.css'

const app = createApp(App)

const naiveComponents = {
  NAlert,
  NAvatar,
  NBadge,
  NBreadcrumb,
  NButton,
  NCard,
  NCheckbox,
  NDatePicker,
  NDialogProvider,
  NDivider,
  NDrawer,
  NDrawerContent,
  NDropdown,
  NEmpty,
  NForm,
  NFormItem,
  NImage,
  NImageGroup,
  NInput,
  NInputNumber,
  NMenu,
  NMessageProvider,
  NModal,
  NPagination,
  NPopconfirm,
  NPopover,
  NProgress,
  NRadio,
  NRadioButton,
  NRadioGroup,
  NScrollbar,
  NSelect,
  NSkeleton,
  NSpin,
  NSwitch,
  NTabPane,
  NTabs,
  NTag,
  NTooltip,
  NUpload
}

for (const [name, component] of Object.entries(naiveComponents)) {
  app.component(name, component)
}

app.use(createPinia())

setupRouterGuards(router)
app.use(router)

setTokenProvider(piniaTokenProvider)

setAuthFailedHandler(() => {
  useUserStore().logout()

  if (!router.currentRoute.value.meta.requiresAuth) return

  const redirect = router.currentRoute.value.fullPath
  if (router.currentRoute.value.name !== 'login') {
    router.replace({
      name: 'login',
      query: { redirect }
    })
  }
})

app.mount('#app')
