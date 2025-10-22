// ===============================
// 🤖 HP ONBOARD BOT
// Comandos: /live e /cadastro
// ===============================

import {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder
} from "discord.js";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

// ----- CONFIGURAÇÕES -----
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const token = process.env.TOKEN;
const CLIENT_ID = "1430498163621498943"; // ID do bot
const GUILD_ID = "1044362905505763388"; // ID do servidor Hora do Piloto

// ----- REGISTRA OS COMANDOS SLASH -----
const commands = [
  // 🎥 /live
  new SlashCommandBuilder()
    .setName("live")
    .setDescription("🎥 Seleciona uma onboard ao vivo de um piloto"),

  // 📋 /cadastro
  new SlashCommandBuilder()
    .setName("cadastro")
    .setDescription("📋 Gerencia os pilotos e canais")
    .addSubcommand(sub =>
      sub
        .setName("add")
        .setDescription("Adiciona um novo piloto")
        .addStringOption(opt =>
          opt.setName("nome").setDescription("Nome do piloto").setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName("canal").setDescription("ID do canal do YouTube").setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("update")
        .setDescription("Atualiza o canal de um piloto existente")
        .addStringOption(opt =>
          opt.setName("nome").setDescription("Nome do piloto").setRequired(true)
        )
        .addStringOption(opt =>
          opt.setName("canal").setDescription("Novo ID do canal do YouTube").setRequired(true)
        )
    )
    .addSubcommand(sub =>
      sub
        .setName("remove")
        .setDescription("Remove um piloto do sistema")
        .addStringOption(opt =>
          opt.setName("nome").setDescription("Nome do piloto").setRequired(true)
        )
    )
].map(cmd => cmd.toJSON());

// ----- REGISTRA OS COMANDOS NO DISCORD -----
const rest = new REST({ version: "10" }).setToken(token);

(async () => {
  try {
    console.log("🚀 Registrando comandos /live e /cadastro...");

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );

    // ----- REMOVE COMANDOS GLOBAIS DUPLICADOS -----
    const globalCommands = await rest.get(Routes.applicationCommands(CLIENT_ID));
    if (globalCommands.length > 0) {
      console.log(`🧹 Removendo ${globalCommands.length} comando(s) global(is)...`);
      for (const cmd of globalCommands) {
        await rest.delete(`${Routes.applicationCommands(CLIENT_ID)}/${cmd.id}`);
        console.log(`❌ Removido: ${cmd.name}`);
      }
    }

    console.log("✅ Comandos /live e /cadastro registrados com sucesso!");
  } catch (error) {
    console.error("❌ Erro ao registrar os comandos:", error);
  }
})();

// ----- EVENTO DE INICIALIZAÇÃO -----
client.once("ready", () => {
  console.log(`✅ HP Onboard Bot conectado como ${client.user.tag}`);
  client.user.setActivity("Hora do Piloto • Onboards", { type: 0 });
});

// ===================================
// 🎥 COMANDO /LIVE (corrigido com deferReply)
// ===================================
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "live") return;

  try {
    // Defer reply para evitar timeout (erro 10062)
    await interaction.deferReply({ ephemeral: true });

    // Lê o arquivo atualizado
    const data = JSON.parse(fs.readFileSync("pilotos.json", "utf8"));
    const pilotos = data.pilotos;

    if (!pilotos || pilotos.length === 0) {
      await interaction.editReply("⚠️ Nenhum piloto cadastrado no momento.");
      return;
    }

    // Cria o menu com os pilotos
    const menu = new StringSelectMenuBuilder()
      .setCustomId("selecionar_piloto")
      .setPlaceholder("Selecione o piloto 🎮")
      .addOptions(
        pilotos.map(p => ({
          label: p.nome,
          value: p.canal
        }))
      );

    const row = new ActionRowBuilder().addComponents(menu);

    await interaction.editReply({
      content: "🎥 Escolha o piloto para abrir a onboard ao vivo:",
      components: [row]
    });

  } catch (err) {
    console.error("Erro no comando /live:", err);
    if (!interaction.replied)
      await interaction.reply({ content: "❌ Ocorreu um erro ao processar o comando.", ephemeral: true });
  }
});

// ===================================
// 🧩 EVENTO DO MENU (ao clicar no piloto)
// ===================================
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isStringSelectMenu() || interaction.customId !== "selecionar_piloto") return;

  try {
    const canalId = interaction.values[0];
    const link = `https://www.youtube.com/channel/${canalId}/live`;

    const embed = new EmbedBuilder()
      .setColor("#ff0000")
      .setTitle("🔴 Onboard ao Vivo")
      .setDescription(`[Clique aqui para assistir no YouTube](${link})`)
      .setThumbnail("https://i.imgur.com/8jRkzvS.png")
      .setFooter({ text: "Hora do Piloto • Multiviewer Discord" });

    await interaction.reply({ embeds: [embed], ephemeral: false });
  } catch (err) {
    console.error("Erro ao abrir onboard:", err);
  }
});

// ===================================
// 📋 COMANDO /CADASTRO (restrito à Diretoria)
// ===================================
client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "cadastro") return;

  const cargoDiretoria = interaction.member.roles.cache.find(r => r.name === "Diretoria");
  if (!cargoDiretoria) {
    await interaction.reply({
      content: "🚫 Apenas membros da **Diretoria** podem usar este comando.",
      ephemeral: true
    });
    return;
  }

  const sub = interaction.options.getSubcommand();
  const nome = interaction.options.getString("nome");
  const canal = interaction.options.getString("canal");
  const file = "pilotos.json";
  let data = JSON.parse(fs.readFileSync(file, "utf8"));

  if (sub === "add") {
    if (data.pilotos.find(p => p.nome.toLowerCase() === nome.toLowerCase())) {
      return interaction.reply({ content: "⚠️ Este piloto já está cadastrado.", ephemeral: true });
    }
    data.pilotos.push({ nome, canal });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
    return interaction.reply({ content: `✅ Piloto **${nome}** adicionado com sucesso!`, ephemeral: true });
  }

  if (sub === "update") {
    const piloto = data.pilotos.find(p => p.nome.toLowerCase() === nome.toLowerCase());
    if (!piloto) return interaction.reply({ content: "❌ Piloto não encontrado.", ephemeral: true });
    piloto.canal = canal;
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
    return interaction.reply({ content: `🔁 Canal de **${nome}** atualizado!`, ephemeral: true });
  }

  if (sub === "remove") {
    const inicial = data.pilotos.length;
    data.pilotos = data.pilotos.filter(p => p.nome.toLowerCase() !== nome.toLowerCase());
    if (data.pilotos.length === inicial)
      return interaction.reply({ content: "❌ Piloto não encontrado.", ephemeral: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
    return interaction.reply({ content: `🗑️ Piloto **${nome}** removido com sucesso!`, ephemeral: true });
  }
});

// ----- LOGIN -----
client.login(token);
