package com.genuinemuffinman.mealapp.data.local

import com.google.common.truth.Truth.assertThat
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Test

class PantryItemDaoTest {
    private lateinit var db: MealAppDatabase
    private lateinit var dao: PantryItemDao

    @Before
    fun setup() {
        db = Room.inMemoryDatabaseBuilder(
            androidx.test.core.app.ApplicationProvider.getApplicationContext(),
            MealAppDatabase::class.java
        ).build()
        dao = db.pantryItemDao()
    }

    @Test
    fun crudRoundtrip() = runBlocking {
        val item = PantryItem(
            name = "milk",
            quantity = 1.0,
            unit = "qt",
            location = PantryLocation.FRIDGE
        )
        val id = dao.insert(item)
        val fetched = dao.getById(id)
        assertThat(fetched).isNotNull()
        assertThat(fetched!!.name).isEqualTo("milk")

        dao.update(fetched.copy(quantity = 2.0))
        assertThat(dao.getById(id)!!.quantity).isEqualTo(2.0)

        dao.delete(fetched)
        assertThat(dao.getById(id)).isNull()
    }

    @Test
    fun observeAllSortedByName() = runBlocking {
        dao.insert(PantryItem("zucchini", 1.0, "u", PantryLocation.PANTRY))
        dao.insert(PantryItem("apple", 2.0, "u", PantryLocation.PANTRY))
        val all = dao.observeAll().first()
        assertThat(all.map { it.name }).containsExactly("apple", "zucchini").inOrder()
    }
}
