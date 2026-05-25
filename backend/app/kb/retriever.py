import os
import logging

from app.core.config import settings

logger = logging.getLogger(__name__)


def _get_embedding(text: str) -> list[float]:
    try:
        import requests

        response = requests.post(
            "http://localhost:11434/api/embed",
            json={
                "model": "qwen3-embedding:0.6b",
                "input": text,
            },
            timeout=30,
        )
        data = response.json()
        emb = data["embeddings"][0]
        logger.debug(f"Got embedding, dim={len(emb)}")
        return emb
    except Exception as e:
        logger.warning(f"Failed to get embedding from Ollama: {e}")
        return [0.0] * 1024


def _get_embeddings_batch(texts: list[str]) -> list[list[float]]:
    try:
        import requests

        response = requests.post(
            "http://localhost:11434/api/embed",
            json={
                "model": "qwen3-embedding:0.6b",
                "input": texts,
            },
            timeout=120,
        )
        data = response.json()
        embeddings = data["embeddings"]
        logger.debug(f"Got {len(embeddings)} embeddings in batch")
        return embeddings
    except Exception as e:
        logger.warning(f"Failed to get batch embeddings from Ollama: {e}")
        return [[0.0] * 1024 for _ in texts]


def _get_embedding_dim() -> int:
    try:
        emb = _get_embedding("test")
        return len(emb)
    except Exception:
        return 1024


def search_kb(query: str, collection_name: str = "", top_k: int = 5) -> list[dict]:
    try:
        from pymilvus import Collection, connections

        connections.connect(alias="default", uri=settings.MILVUS_URI)

        collections = []
        if collection_name:
            collections.append(collection_name)
        else:
            from pymilvus import utility
            collections = utility.list_collections()

        query_embedding = _get_embedding(query)

        results = []
        for col_name in collections:
            try:
                col = Collection(col_name)
                col.load()

                search_params = {"metric_type": "COSINE", "params": {"nprobe": 10}}
                hits = col.search(
                    data=[query_embedding],
                    anns_field="embedding",
                    param=search_params,
                    limit=top_k,
                    output_fields=["text", "source"],
                )
                for hit in hits[0]:
                    if hit.score > 0.3:
                        results.append({
                            "content": hit.entity.get("text", ""),
                            "source": hit.entity.get("source", col_name),
                            "score": hit.score,
                        })
            except Exception:
                continue

        connections.disconnect("default")
        return results
    except ImportError:
        return []
    except Exception:
        return []


async def process_document(file_path: str, collection_name: str):
    ext = os.path.splitext(file_path)[1].lower()
    logger.info(f"Processing document: {file_path}, collection: {collection_name}, ext: {ext}")

    try:
        if ext == ".pdf":
            result = await _process_pdf(file_path, collection_name)
        elif ext in (".docx", ".doc"):
            result = await _process_docx(file_path, collection_name)
        elif ext in (".md", ".markdown", ".txt"):
            result = await _process_text(file_path, collection_name)
        else:
            logger.warning(f"Unsupported file type: {ext}")
            return 0

        logger.info(f"Document processed, {result} chunks stored")
        return result
    except Exception as e:
        logger.exception(f"Failed to process document {file_path}: {e}")
        return 0


async def _process_pdf(file_path: str, collection_name: str):
    try:
        from langchain_community.document_loaders import PyPDFLoader
        from langchain_text_splitters import RecursiveCharacterTextSplitter

        loader = PyPDFLoader(file_path)
        docs = loader.load()
        logger.info(f"PDF loaded: {len(docs)} pages from {file_path}")
        return await _store_chunks(docs, file_path, collection_name)
    except ImportError as e:
        logger.error(f"ImportError processing PDF: {e}")
        return 0
    except Exception as e:
        logger.exception(f"Error processing PDF {file_path}: {e}")
        return 0


async def _process_docx(file_path: str, collection_name: str):
    try:
        from langchain_community.document_loaders import Docx2txtLoader
        from langchain_text_splitters import RecursiveCharacterTextSplitter

        loader = Docx2txtLoader(file_path)
        docs = loader.load()
        return await _store_chunks(docs, file_path, collection_name)
    except ImportError:
        return 0
    except Exception:
        return 0


async def _process_text(file_path: str, collection_name: str):
    try:
        from langchain_community.document_loaders import TextLoader
        from langchain_text_splitters import RecursiveCharacterTextSplitter

        loader = TextLoader(file_path, encoding="utf-8")
        docs = loader.load()
        return await _store_chunks(docs, file_path, collection_name)
    except ImportError:
        return 0
    except Exception:
        return 0


async def _store_chunks(docs, file_path: str, collection_name: str):
    try:
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        from pymilvus import Collection, connections, FieldSchema, CollectionSchema, DataType

        splitter = RecursiveCharacterTextSplitter(
            chunk_size=500,
            chunk_overlap=50,
        )
        chunks = splitter.split_documents(docs)
        logger.info(f"Split {len(docs)} docs into {len(chunks)} chunks")

        connections.connect(alias="default", uri=settings.MILVUS_URI)
        logger.info(f"Connected to Milvus at {settings.MILVUS_URI}")

        dim = _get_embedding_dim()
        logger.info(f"Embedding dimension: {dim}")

        try:
            col = Collection(collection_name)
            logger.info(f"Collection '{collection_name}' exists")
        except Exception:
            logger.info(f"Creating new collection '{collection_name}' with dim={dim}")
            fields = [
                FieldSchema(name="id", dtype=DataType.INT64, is_primary=True, auto_id=True),
                FieldSchema(name="embedding", dtype=DataType.FLOAT_VECTOR, dim=dim),
                FieldSchema(name="text", dtype=DataType.VARCHAR, max_length=65535),
                FieldSchema(name="source", dtype=DataType.VARCHAR, max_length=255),
            ]
            schema = CollectionSchema(fields, collection_name)
            col = Collection(collection_name, schema)

        index_params = {
            "index_type": "IVF_FLAT",
            "metric_type": "COSINE",
            "params": {"nlist": 128},
        }
        try:
            col.create_index(field_name="embedding", index_params=index_params)
        except Exception:
            pass
        col.load()

        batch_size = 50
        all_embeddings = []
        texts = [chunk.page_content for chunk in chunks]
        
        logger.info(f"Generating embeddings for {len(texts)} chunks in batches of {batch_size}")
        for i in range(0, len(texts), batch_size):
            batch = texts[i:i + batch_size]
            embeddings = _get_embeddings_batch(batch)
            all_embeddings.extend(embeddings)
            logger.info(f"  Batch {i//batch_size + 1}: {len(embeddings)} embeddings")

        entities = []
        for i, chunk in enumerate(chunks):
            entities.append({
                "embedding": all_embeddings[i],
                "text": chunk.page_content,
                "source": chunk.metadata.get("source", file_path),
            })

        if entities:
            col.insert(entities)
            col.flush()
            logger.info(f"Inserted {len(entities)} entities into '{collection_name}'")

        connections.disconnect("default")
        return len(chunks)
    except ImportError as e:
        logger.error(f"ImportError storing chunks: {e}")
        return 0
    except Exception as e:
        logger.exception(f"Error storing chunks: {e}")
        return 0


def ensure_upload_dir():
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
