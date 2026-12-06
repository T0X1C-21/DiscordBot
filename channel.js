function channelGuard(id) {
  if (!/^[1-9]\d{16,19}$/.test(id || '')) {
    throw Error('Set DISCORD_TEXT_CHANNEL_ID to one Discord text channel ID before starting.')
  }
  return channel => channel?.id === id && !!channel.guildId && !channel.isThread?.()
}
module.exports = {channelGuard}
