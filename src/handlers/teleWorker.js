import Telegram from '../utils/telegram.js'
import { BOT_TOKEN, ROBOT_NAME } from '../config/index.js'
import { reqJavbus } from '../utils/javbus.js'
import { reqLtx, reqMissav, jableLink, onejavLink, reqBitsearch } from '../utils/video.js'
import { reqPornhub } from '../utils/pornhub.js'
import { reqXHamster } from '../utils/xhamster.js'
import moment from 'moment'
moment.locale('zh-cn')

export default async request => {
  try {
    const body = await request.json()

    const MESSAGE = {
      chat_id: body.message.chat.id,
      chat_type: body.message.chat.type,
      message_id: body.message.message_id,
      first_name: body.message.chat.first_name,
      last_name: body.message.chat.last_name,
      text: body.message.text.toLowerCase()
    }

    const headers = new Headers({
      'content-type': 'application/json;charset=UTF-8'
    })
    const RETURN_OK = new Response('working', { status: 200, headers: headers })

    const bot = new Telegram(BOT_TOKEN, MESSAGE)

    const help_text = `
      欢迎使用寻龙机器人,请输入命令格式: \n
        /start 欢迎语 \n
        /av ssni-888 查询磁链+LTX+视频 \n
        /play ssni-888 在线视频(MissAV/Jable) \n
        /hot OneJAV素人热门 \n
        /state 5 查询历史 \n
        /show ht/mv/lg/tr/cm 关键字查询P站 \n
        /xv 麻豆 关键字查询P站 \n
        /xm 4k 关键字查询XHAMSTER站 \n
      由 Cloudflare Worker 强力驱动
    `

    const state = { start: Date.now(), date: {} }

    const codeRegex = /^([a-z]+)(?:-|_|\s)?([0-9]+)$/

    if (body.message.sticker) {
      await bot.sendText(MESSAGE.chat_id, help_text)
      return RETURN_OK
    }
    if (MESSAGE.text.startsWith('/start')) {
      await bot.sendText(MESSAGE.chat_id, help_text)
      return RETURN_OK
    } else if (MESSAGE.text === '/state') {
      let buffer = drawState(5)
      await bot.sendText(MESSAGE.chat_id, buffer)
      return RETURN_OK
    } else if (MESSAGE.text.startsWith('/state')) {
      let days = MESSAGE.text.replace('/av', '').trim()
      let buffer = drawState(days)
      await bot.sendText(MESSAGE.chat_id, buffer)
      return RETURN_OK
    } else if (MESSAGE.text === '/av') {
      await bot.sendText(MESSAGE.chat_id, help_text)
      return RETURN_OK
    } else if (MESSAGE.text.startsWith('/av')) {
      const today = moment().format('YYYY-MM-DD')
      if (state.date[today]) state.date[today]++
      else state.date[today] = 1

      let code = MESSAGE.text.replace('/av', '').trim().replace(/[^a-z0-9-]+$/i, '')
      if (codeRegex.test(code)) {
        code = code.match(codeRegex)
        code = code[1] + '-' + code[2]
      }

      let isPrivate = MESSAGE.chat_type === 'private'
      let max = isPrivate ? 10 : 3

      try {
        if (isPrivate) await bot.sendText(MESSAGE.chat_id, `开始查找车牌：${code} ……`)

        let title = '', cover = '', magnet = [], list = []
        try {
          ;({ title, cover, magnet, list } = await reqJavbus(code))
        } catch (e) {
          await bot.sendText(MESSAGE.chat_id, 'JavBus 没查到这个番号（FC2 等常见），下面给其他站链接')
        }

        const media = {
          url: cover || '',
          caption: title || ''
        }
        if (cover) await bot.sendPhoto(MESSAGE.chat_id, media)

        if (magnet.length || list.length) {
          let message = ''
          if (magnet.length) {
            magnet.every((item, i) => {
              message += '\n----------------------\n日期: ' + item.dateTime
              message += '\n大小: ' + item.size
              if (item.is_hd) message += '\n分辨率: ' + item.is_hd
              if (item.has_subtitle) message += '\n字幕: 有' + item.has_subtitle
              message +=
                '\n磁力链接: ' + '\n' + '<code>' + item.link + '</code>'
              return i + 1 < max
            })
          }
          if (list.length) {
            list.every((list, i) => {
              message +=
                '\n----------------------\n点击观看: <a href="' +
                list.link +
                '">' +
                list.title +
                '</a>'
              message += '\n时长: ' + list.duration
              if (list.view) message += '\n观看人数: ' + list.view
              return i + 1 < max
            })
          }
          if (!isPrivate && magnet.length > max) {
            message += `\n-----------\n在群聊中发车，还有 ${magnet.length -
              max} 个Magnet链接没有显示\n与 ${ROBOT_NAME} 机器人单聊可以显示所有链接`
          }
          await bot.sendText(MESSAGE.chat_id, message)
        } else {
          await bot.sendText(MESSAGE.chat_id, '还没有相关链接')
        }
        const [ltx, missav] = await Promise.all([reqLtx(code), reqMissav(code)])
        let vmsg = '🎬 在线视频 / 资源库\n'
        if (ltx) vmsg += '\n📚 LTX: <a href="' + ltx.link + '">' + ltx.title + '</a>\n'
        if (missav) {
          vmsg += '\n▶️ MissAV: <a href="' + missav.link + '">点击播放</a>\n'
          if (missav.m3u8) vmsg += '🎞 m3u8: <code>' + missav.m3u8 + '</code>\n'
        }
        vmsg += '\n▶️ Jable: <a href="' + jableLink(code) + '">点击播放</a>\n'
        vmsg += '\n🧲 OneJAV磁链: <a href="' + onejavLink(code) + '">点击查看</a>\n'
        const bits = await reqBitsearch(code)
        for (const b of bits) vmsg += '\n🧲 ' + b.name + '\n<code>' + b.link + '</code>\n'
        await bot.sendText(MESSAGE.chat_id, vmsg)
      } catch (e) {
        await bot.sendText(MESSAGE.chat_id, e.message)
      }
      return RETURN_OK
        } else if (MESSAGE.text.startsWith('/play') || MESSAGE.text.startsWith('/video')) {
      let code = MESSAGE.text.replace(/^\/(play|video)/, '').trim().replace(/[^a-z0-9-]+$/i, '')
      if (codeRegex.test(code)) {
        const m = code.match(codeRegex)
        code = m[1] + '-' + m[2]
      }
      try {
        await bot.sendText(MESSAGE.chat_id, `开始查找视频：${code} ……`)
        const [ltx, missav] = await Promise.all([reqLtx(code), reqMissav(code)])
        let message = '🎬 ' + code.toUpperCase() + ' 在线视频\n'
        if (ltx) message += '\n📚 LTX资源库: <a href="' + ltx.link + '">' + ltx.title + '</a>\n'
        if (missav) {
          message += '\n▶️ MissAV播放页: <a href="' + missav.link + '">' + missav.title + '</a>\n'
          if (missav.m3u8) message += '🎞 m3u8直链: <code>' + missav.m3u8 + '</code>\n'
        } else {
          message += '\nMissAV 未找到该番号\n'
        }
        message += '\n▶️ Jable播放页: <a href="' + jableLink(code) + '">' + code.toUpperCase() + '</a>\n'
        message += '\n🧲 OneJAV磁链: <a href="' + onejavLink(code) + '">点击查看</a>\n'
        await bot.sendText(MESSAGE.chat_id, message)
      } catch (e) {
        await bot.sendText(MESSAGE.chat_id, e.message)
      }
      return RETURN_OK
} else if (MESSAGE.text.startsWith('/hot')) {
      await bot.sendText(MESSAGE.chat_id, '🔥 OneJAV 素人热门\n\n<a href="https://onejav.com/popular/?amateur=1">点击打开热门榜</a>\n\n查某个番号的磁链用 /av 番号')
      return RETURN_OK
} else if (MESSAGE.text.startsWith('/xv')) {
      const today = moment().format('YYYY-MM-DD')
      if (state.date[today]) state.date[today]++
      else state.date[today] = 1

      let code = MESSAGE.text.replace('/xv', '').trim()

      let isPrivate = MESSAGE.chat_type === 'private'
      let max = isPrivate ? 10 : 3

      try {
        if (isPrivate)
          await bot.sendText(MESSAGE.chat_id, `开始查找关键字：${code} ……`)

        let { list } = await reqPornhub(code, false)

        if (list.length) {
          let message = '关键字查询：[' + code + ']\n'
          list.every((list, i) => {
            message +=
              '\n----------------------\n点击观看: <a href="' +
              list.link +
              '">' +
              list.title +
              '</a>'
            message += '\n时长: ' + list.duration
            message += '\n好评率: ' + list.good
            message += '\n观看人数: ' + list.views
            return i + 1 < max
          })
          await bot.sendText(MESSAGE.chat_id, message)
        } else {
          await bot.sendText(MESSAGE.chat_id, '还没有相关链接')
        }
      } catch (e) {
        await bot.sendText(MESSAGE.chat_id, e.message)
      }
      return RETURN_OK
    } else if (MESSAGE.text.startsWith('/show')) {
      const today = moment().format('YYYY-MM-DD')
      if (state.date[today]) state.date[today]++
      else state.date[today] = 1

      let code = MESSAGE.text.replace('/show', '').trim()

      let isPrivate = MESSAGE.chat_type === 'private'
      let max = isPrivate ? 10 : 3

      try {
        if (isPrivate) await bot.sendText(MESSAGE.chat_id, `开始推荐热门 ……`)

        let { list } = await reqPornhub(code, true)

        if (list.length) {
          let message = '推荐热门查询：[' + code + ']\n'
          list.every((list, i) => {
            message +=
              '\n----------------------\n点击观看: <a href="' +
              list.link +
              '">' +
              list.title +
              '</a>'
            message += '\n时长: ' + list.duration
            message += '\n好评率: ' + list.good
            message += '\n观看人数: ' + list.views
            return i + 1 < max
          })
          await bot.sendText(MESSAGE.chat_id, message)
        } else {
          await bot.sendText(MESSAGE.chat_id, '还没有相关链接')
        }
      } catch (e) {
        await bot.sendText(MESSAGE.chat_id, e.message)
      }
      return RETURN_OK
    } else if (MESSAGE.text.startsWith('/xm')) {
      const today = moment().format('YYYY-MM-DD')
      if (state.date[today]) state.date[today]++
      else state.date[today] = 1

      let code = MESSAGE.text.replace('/xv', '').trim()

      let isPrivate = MESSAGE.chat_type === 'private'
      let max = isPrivate ? 10 : 3

      try {
        if (isPrivate) await bot.sendText(MESSAGE.chat_id, `开始推荐资源：${code} ……`)

        let { list } = await reqXHamster(code)

        if (list.length) {
          let message = '推荐资源：[' + code + ']\n'
          list.every((list, i) => {
            message +=
              '\n----------------------\n点击观看: <a href="' +
              list.link +
              '">' +
              list.title +
              '</a>'
            message += '\n时长：' + list.duration
            return i + 1 < max
          })
          await bot.sendText(MESSAGE.chat_id, message)
        } else {
          await bot.sendText(MESSAGE.chat_id, '还没有相关链接')
        }
      } catch (e) {
        await bot.sendText(MESSAGE.chat_id, e.message)
      }
      return RETURN_OK
    } else {
      await bot.sendText(MESSAGE.chat_id, help_text)
      return RETURN_OK
    }

    ///////////////// 绘制 ///////////////////////////////
    function drawState(range) {
      let now = moment()
      let earlyDay = moment().subtract(range, 'day')
      let date = [],
        data = []
      while (earlyDay.diff(now) <= 0) {
        let dateKey = earlyDay.format('YYYY-MM-DD')
        date.push(dateKey)
        if (state.date[dateKey]) data.push(state.date[dateKey])
        else data.push(0)
        earlyDay = earlyDay.add(1, 'day')
      }
      let message =
        '从 ' +
        moment(state.start).fromNow() +
        ' 开始工作\n\n       日期       : 查询车牌号次数'
      date.forEach((d, i) => {
        message += '\n' + d + ' : ' + data[i]
      })
      return message
    }
  } catch (err) {
    return new Response(err.stack || err)
  }
}
