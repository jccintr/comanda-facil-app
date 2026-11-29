import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';

/** Grava o texto num arquivo temporário e abre o "compartilhar" do Android (Drive, WhatsApp, e-mail...). */
export async function compartilharTexto(nome, conteudo, mimeType) {
  const arquivo = new File(Paths.cache, nome);
  if (arquivo.exists) arquivo.delete();
  arquivo.create();
  arquivo.write(conteudo);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Este aparelho não permite compartilhar arquivos.');
  await Sharing.shareAsync(arquivo.uri, { mimeType, dialogTitle: nome });
}

/** Abre o seletor de arquivos e devolve o texto do arquivo escolhido (ou null se cancelou). */
export async function escolherArquivoTexto() {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets?.length) return null;
  return new File(r.assets[0].uri).text();
}
